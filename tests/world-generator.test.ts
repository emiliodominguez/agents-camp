import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
	generateWorld,
	findRoute,
	cellKey,
	inBounds,
	neighboringRegion,
	oppositeDirection,
	regionExits,
	type Region
} from '../src/game/world-generator'
import { villageTheme } from '../src/themes/village'
import { campColumns, campRows } from '../src/game/world'
import { generateResidents } from '../shared/encounters'

/** Serialize the world while preserving Maps and Sets.
 * @param seed - World seed.
 * @returns A comparable deterministic snapshot.
 */
function snapshot(seed: number, region: Region = { x: 0, y: 0 }): string {
	return JSON.stringify(generateWorld(seed, villageTheme, [], region), function serialize(_key, value) {
		return value instanceof Set ? [...value] : value instanceof Map ? [...value.entries()] : value
	})
}

test('same seed and region reproduce the complete world independently of visits', function deterministic() {
	assert.equal(snapshot(12345), snapshot(12345))
	assert.notEqual(snapshot(12345), snapshot(54321))
	const before = snapshot(12345, { x: -1, y: 2 })
	snapshot(12345, { x: 10, y: -2 })
	assert.equal(before, snapshot(12345, { x: -1, y: 2 }))
	assert.notEqual(before, snapshot(12345))
})

test('100 regions keep every exit, resident, curiosity, landmark and spark reachable', function reachable() {
	for (let seed = 0; seed < 100; seed += 1) {
		const world = generateWorld(seed, villageTheme, [], { x: (seed % 9) - 4, y: (seed % 7) - 3 })
		assert.equal(world.ground.length, campColumns * campRows)
		assert(world.crystals.length >= 6 && world.crystals.length <= 10, 'variable sparks in seed ' + seed)
		assert.equal(new Set(world.crystals.map(cellKey)).size, world.crystals.length)
		assert.equal(world.residentSites.length, 6)
		assert.equal(new Set(world.residentSites.map(cellKey)).size, 6)
		assert.equal(world.exits.length, 4)
		assert(world.curiosities.length >= 2 && world.curiosities.length <= 4)
		assert.equal(
			new Set(
				world.curiosities.map(function kind(item) {
					return item.kind
				})
			).size,
			world.curiosities.length
		)
		assert(Math.hypot(world.residentSites[0].column - world.spawn.column, world.residentSites[0].row - world.spawn.row) < 5)
		assert(Math.hypot(world.curiosities[0].column - world.spawn.column, world.curiosities[0].row - world.spawn.row) < 5)
		assert(!world.blocked.has(cellKey(world.spawn)))
		const targets = [
			...world.locations.values(),
			...world.residentSites,
			...world.exits.map(function cell(exit) {
				return exit.cell
			}),
			...world.curiosities,
			...world.landmarks,
			...world.crystals,
			world.dealer
		]
		for (const target of targets) {
			assert(inBounds(target), 'bounds in seed ' + seed)
			assert(!world.blocked.has(cellKey(target)), 'unblocked ' + cellKey(target) + ' in seed ' + seed)
			const route = findRoute(world.spawn, target, world.blocked)
			assert(route.length > 0, 'reachable ' + cellKey(target) + ' in seed ' + seed)
			for (let index = 1; index < route.length; index += 1)
				assert.equal(Math.abs(route[index].column - route[index - 1].column) + Math.abs(route[index].row - route[index - 1].row), 1)
		}
	}
})

test('saved custom plots join the generated network without changing saved agents', function legacy() {
	const agent = { id: 'custom', tile: { column: 31, row: 24 } }
	const before = JSON.stringify(agent)
	const world = generateWorld(987, villageTheme, [agent])
	const home = world.locations.get(cellKey(agent.tile))!
	assert(home)
	assert(findRoute(world.spawn, home, world.blocked).length > 0)
	assert.equal(JSON.stringify(agent), before)
	assert.deepEqual(generateWorld(987, villageTheme, [agent], { x: 1, y: 0 }), generateWorld(987, villageTheme, [], { x: 1, y: 0 }))
})

test('all neighboring edges line up in negative and positive regions', function matchedEdges() {
	for (const seed of [0, 1, 12345, 0xffffffff]) {
		for (let x = -4; x <= 4; x += 1)
			for (let y = -4; y <= 4; y += 1) {
				const region = { x, y }
				for (const exit of regionExits(seed, region)) {
					const neighbor = neighboringRegion(region, exit.direction)
					const incoming = regionExits(seed, neighbor).find(function opposite(other) {
						return other.direction === oppositeDirection(exit.direction)
					})!
					if (exit.direction === 'north' || exit.direction === 'south') assert.equal(exit.cell.column, incoming.cell.column)
					else assert.equal(exit.cell.row, incoming.cell.row)
				}
			}
	}
})

test('biomes vary ecology, water, curiosities and journal goals, beyond their palettes', function variedBiomes() {
	const samples = new Map<string, { water: number; trees: number; flowers: number; mushrooms: number; count: number }>()
	const quests = new Set<string>()
	const curiosities = new Set<string>()
	const palettes = new Set<number>()
	for (let x = 0; x < 60; x += 1) {
		const world = generateWorld(445566, villageTheme, [], { x, y: 3 })
		const sample = samples.get(world.biome.id) ?? { water: 0, trees: 0, flowers: 0, mushrooms: 0, count: 0 }
		sample.count += 1
		sample.water += world.ground.filter(function water(cell) {
			return cell.terrain === 'water'
		}).length
		sample.trees += world.objects.filter(function tree(object) {
			return object.sprite.startsWith('tree-')
		}).length
		sample.flowers += world.objects.filter(function flower(object) {
			return object.sprite === 'flowers'
		}).length
		sample.mushrooms += world.objects.filter(function mushroom(object) {
			return object.sprite === 'mushrooms'
		}).length
		samples.set(world.biome.id, sample)
		quests.add(world.quest.kind)
		palettes.add(world.palette.grass)
		for (const curiosity of world.curiosities) curiosities.add(curiosity.kind)
	}
	assert.equal(samples.size, 6)
	assert.equal(palettes.size, 6)
	assert.equal(quests.size, 4)
	assert.equal(curiosities.size, 8)
	assert(samples.get('wetland')!.water / samples.get('wetland')!.count > (samples.get('heath')!.water / samples.get('heath')!.count) * 3)
	assert(samples.get('woodland')!.trees / samples.get('woodland')!.count > (samples.get('meadow')!.trees / samples.get('meadow')!.count) * 3)
	assert(samples.get('moonfen')!.mushrooms / samples.get('moonfen')!.count > (samples.get('meadow')!.mushrooms / samples.get('meadow')!.count) * 2)
})

test('pathfinding refuses obstacles and outside-world destinations', function blocked() {
	assert.deepEqual(findRoute({ column: 2, row: 2 }, { column: 3, row: 2 }, new Set(['3,2'])), [])
	assert.deepEqual(findRoute({ column: 2, row: 2 }, { column: -1, row: 2 }, new Set()), [])
	assert.deepEqual(findRoute({ column: -1, row: 2 }, { column: 3, row: 2 }, new Set()), [])
	assert.deepEqual(findRoute({ column: 2.5, row: 2 }, { column: 3, row: 2 }, new Set()), [])
})

test('journal goals are achievable even in regions with the minimum local population', function achievableGoals() {
	const regression = generateWorld(2, villageTheme)
	assert.equal(regression.quest.kind, 'friends')
	assert.equal(generateResidents(2, 0, 0).length, 2)
	assert.equal(regression.quest.target, 2)
	assert.match(regression.quest.description, /two locals/)
	let minimumPopulationGoals = 0
	const checkedKinds = new Set<string>()
	for (let seed = 0; seed < 80; seed += 1) {
		const region = { x: (seed % 5) - 2, y: (seed % 3) - 1 }
		const world = generateWorld(seed, villageTheme, [], region)
		const population = generateResidents(seed, region.x, region.y).length
		const available = {
			crystals: world.crystals.length,
			discoveries: world.landmarks.length,
			curiosities: world.curiosities.length,
			friends: population
		}
		assert(world.quest.target > 0 && world.quest.target <= available[world.quest.kind], 'achievable journal in seed ' + seed)
		checkedKinds.add(world.quest.kind)
		if (world.quest.kind === 'friends') {
			assert.equal(world.quest.target, 2)
			assert.match(world.quest.description, /two locals/)
			if (population === 2) minimumPopulationGoals += 1
		} else if (world.quest.kind === 'discoveries') assert.match(world.quest.description, /three hidden landmarks/)
		else assert(world.quest.description.includes(String(world.quest.target)))
	}
	assert.equal(checkedKinds.size, 4)
	assert(minimumPopulationGoals > 0, 'the sample includes minimum-population local-story goals')
})
