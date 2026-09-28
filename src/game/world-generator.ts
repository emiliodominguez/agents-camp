import { emptyPlots, campColumns, campRows, playerSpawn } from './world'
import type { Villager } from '../../shared/agents'
import type { Placement, Theme } from '../themes/types'

export interface Cell {
	column: number
	row: number
}
export interface Region {
	x: number
	y: number
}
export type Direction = 'north' | 'east' | 'south' | 'west'
export type BiomeId = 'meadow' | 'woodland' | 'wetland' | 'heath' | 'amberwood' | 'moonfen'
export interface WorldBiome {
	id: BiomeId
	name: string
	description: string
}
export interface WorldExit {
	direction: Direction
	cell: Cell
}
export interface Curiosity extends Landmark {
	kind: 'echo' | 'wish' | 'cache' | 'song' | 'riddle' | 'bloom' | 'memory' | 'meteor'
	action: string
	outcome: string
	reward: number
	effect: 'reveal-spark' | 'speed-burst' | 'fireflies'
}
export interface RegionQuest {
	id: string
	title: string
	description: string
	kind: 'crystals' | 'discoveries' | 'curiosities' | 'friends'
	target: number
}
export type Terrain = 'grass' | 'moss' | 'path' | 'water' | 'shore'
export interface GroundCell extends Cell {
	terrain: Terrain
	variation: number
}
export interface Landmark extends Cell {
	id: string
	name: string
	description: string
	sprite: string
}
export interface WorldPalette {
	grass: number
	moss: number
	path: number
	shore: number
	water: number
	deep: number
	fleck: number
}
export interface GeneratedWorld {
	seed: number
	region: Region
	biome: WorldBiome
	exits: WorldExit[]
	residentSites: Cell[]
	curiosities: Curiosity[]
	quest: RegionQuest
	name: string
	weather: 'fireflies' | 'leaves' | 'rain'
	palette: WorldPalette
	ground: GroundCell[]
	objects: Placement[]
	blocked: Set<string>
	homes: Set<string>
	locations: Map<string, Cell>
	landmarks: Landmark[]
	crystals: Cell[]
	spawn: Cell
	dealer: Cell
}
interface BiomeDefinition extends WorldBiome {
	palette: WorldPalette
	weather: GeneratedWorld['weather']
	ponds: number
	waterScale: number
	groves: number
	density: number
	sprites: string[]
	prefixes: string[]
	endings: string[]
}
const biomes: BiomeDefinition[] = [
	{
		id: 'meadow',
		name: 'Wildflower meadow',
		description: 'Open skies, winding paths and far too many flowers.',
		palette: { grass: 0x85a36b, moss: 0x789560, path: 0xddc799, shore: 0xabb992, water: 0x79b7c5, deep: 0x394e4b, fleck: 0xb7c786 },
		weather: 'fireflies',
		ponds: 1,
		waterScale: 0.75,
		groves: 5,
		density: 0.11,
		sprites: ['flowers', 'flowers', 'flowers', 'bush', 'mushrooms', 'rock', 'tree-1'],
		prefixes: ['Clover', 'Dandelion', 'Honey', 'Buttercup', 'Sundrop'],
		endings: ['meadow', 'fields', 'pasture', 'down']
	},
	{
		id: 'woodland',
		name: 'Mosswood forest',
		description: 'Deep green canopies hide curious little clearings.',
		palette: { grass: 0x567e65, moss: 0x436b56, path: 0xc4ac85, shore: 0x8caa92, water: 0x6ba4b1, deep: 0x283f3a, fleck: 0x82a477 },
		weather: 'fireflies',
		ponds: 2,
		waterScale: 0.8,
		groves: 13,
		density: 0.28,
		sprites: ['tree-1', 'tree-1', 'tree-2', 'tree-2', 'mushrooms', 'bush', 'flowers'],
		prefixes: ['Fern', 'Moss', 'Bramble', 'Elder', 'Willow'],
		endings: ['wood', 'grove', 'hollow', 'thicket']
	},
	{
		id: 'wetland',
		name: 'Glasswater marsh',
		description: 'Little islands and bright water under a silver sky.',
		palette: { grass: 0x76a298, moss: 0x628f87, path: 0xc6c4a3, shore: 0xa4bbb1, water: 0x699bbd, deep: 0x314b58, fleck: 0xa1c4b0 },
		weather: 'rain',
		ponds: 6,
		waterScale: 1.5,
		groves: 7,
		density: 0.17,
		sprites: ['bush', 'mushrooms', 'mushrooms', 'flowers', 'tree-2', 'rock'],
		prefixes: ['Glass', 'Ripple', 'Reed', 'Silver', 'Otter'],
		endings: ['water', 'marsh', 'brook', 'mere']
	},
	{
		id: 'heath',
		name: 'Sunstone heath',
		description: 'Golden grass, weathered stones and room to wander.',
		palette: { grass: 0xb7a67b, moss: 0xa0946c, path: 0xe5c49b, shore: 0xc3bc96, water: 0x83abb3, deep: 0x554e43, fleck: 0xd1bc8b },
		weather: 'leaves',
		ponds: 1,
		waterScale: 0.6,
		groves: 3,
		density: 0.13,
		sprites: ['rock', 'rock', 'rock', 'flowers', 'bush', 'tree-2'],
		prefixes: ['Sunstone', 'Copper', 'Tumble', 'Apricot', 'Saffron'],
		endings: ['heath', 'ridge', 'moor', 'rise']
	},
	{
		id: 'amberwood',
		name: 'Amber orchard',
		description: 'A warm orchard full of falling leaves and odd stories.',
		palette: { grass: 0xa29265, moss: 0x8d8055, path: 0xd9b58b, shore: 0xbaa686, water: 0x80a7a5, deep: 0x4b443a, fleck: 0xc3ac76 },
		weather: 'leaves',
		ponds: 2,
		waterScale: 0.75,
		groves: 10,
		density: 0.24,
		sprites: ['tree-2', 'tree-2', 'tree-2', 'tree-1', 'bush', 'flowers', 'mushrooms'],
		prefixes: ['Amber', 'Cider', 'Maple', 'Russet', 'Cinnamon'],
		endings: ['orchard', 'grove', 'vale', 'fold']
	},
	{
		id: 'moonfen',
		name: 'Moonlit garden',
		description: 'Dusky blue grass, luminous spores and a pleasantly strange hush.',
		palette: { grass: 0x7d8da5, moss: 0x697b98, path: 0xc0bbbd, shore: 0xa9b6c3, water: 0x7ca7cd, deep: 0x343e58, fleck: 0xa3a7c2 },
		weather: 'fireflies',
		ponds: 4,
		waterScale: 1.1,
		groves: 8,
		density: 0.23,
		sprites: ['mushrooms', 'mushrooms', 'mushrooms', 'rock', 'tree-1', 'flowers'],
		prefixes: ['Moon', 'Starling', 'Lullaby', 'Velvet', 'Twilight'],
		endings: ['fen', 'garden', 'glade', 'reach']
	}
]
const curiosityPool: Omit<Curiosity, keyof Cell | 'id' | 'effect'>[] = [
	{
		kind: 'echo',
		name: 'A very opinionated stone',
		description: 'It has been waiting for somebody to say hello.',
		sprite: 'rock',
		action: 'Say hello',
		outcome: 'The stone says “finally!” and hums a tiny welcome.',
		reward: 35
	},
	{
		kind: 'wish',
		name: 'The pocket-sized wishing well',
		description: 'No coins required. Small wishes preferred.',
		sprite: 'lamp',
		action: 'Make a little wish',
		outcome: 'A warm light floats away carrying your wish. Something feels possible.',
		reward: 40
	},
	{
		kind: 'cache',
		name: 'A box addressed to nobody',
		description: 'The label reads: “For whoever happens to be you.”',
		sprite: 'chest',
		action: 'Peek inside',
		outcome: 'Inside: a map of a cloud, a brave button and a note saying “keep going”.',
		reward: 55
	},
	{
		kind: 'song',
		name: 'The mushroom choir',
		description: 'Their conductor is a particularly confident toadstool.',
		sprite: 'mushrooms',
		action: 'Listen to the choir',
		outcome: 'The mushrooms perform a magnificently off-key song in your honour.',
		reward: 40
	},
	{
		kind: 'riddle',
		name: 'The backwards signpost',
		description: '“The best way forward is sometimes a little sideways.”',
		sprite: 'sign',
		action: 'Turn it around',
		outcome: 'The other side says “You found the other side!” An unexpectedly good point.',
		reward: 30
	},
	{
		kind: 'bloom',
		name: 'The shy flower',
		description: 'It only opens when somebody pays attention.',
		sprite: 'flowers',
		action: 'Wait a tiny moment',
		outcome: 'One flower opens, then another. A little wave of colour says thank you.',
		reward: 45
	},
	{
		kind: 'memory',
		name: 'The travelling campfire',
		description: 'Its sparks remember everyone who has stopped here.',
		sprite: 'campfire',
		action: 'Share a quiet moment',
		outcome: 'The fire tells a story in sparks: a friend, a path, a place you have not been.',
		reward: 50
	},
	{
		kind: 'meteor',
		name: 'A fallen almost-star',
		description: 'Far too small for a star. Far too bright for a pebble.',
		sprite: 'crystal',
		action: 'Give it a nudge',
		outcome: 'The almost-star lifts an inch into the air. It appears to be learning.',
		reward: 60
	}
]

/** Stable grid key.
 * @param cell - Grid position.
 * @returns The coordinate key.
 */
export function cellKey(cell: Cell): string {
	return `${cell.column},${cell.row}`
}

/** Stable region key.
 * @param region - Region coordinates.
 * @returns The coordinate key.
 */
export function regionKey(region: Region): string {
	return `${region.x},${region.y}`
}

/** Hash seed and coordinates independently of traversal order.
 * @param seed - Journey seed.
 * @param parts - Coordinate and domain values.
 * @returns An unsigned deterministic hash.
 */
export function worldHash(seed: number, ...parts: Array<string | number>): number {
	let hash = (seed ^ 0x811c9dc5) >>> 0
	for (const character of parts.join(':')) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0
	hash ^= hash >>> 16
	hash = Math.imul(hash, 0x85ebca6b)
	hash ^= hash >>> 13
	return hash >>> 0
}

/** Find the adjacent region.
 * @param region - Starting coordinates.
 * @param direction - Travel direction.
 * @returns The neighboring coordinates.
 */
export function neighboringRegion(region: Region, direction: Direction): Region {
	return {
		x: region.x + (direction === 'east' ? 1 : direction === 'west' ? -1 : 0),
		y: region.y + (direction === 'south' ? 1 : direction === 'north' ? -1 : 0)
	}
}

/** Find the incoming edge after crossing a boundary.
 * @param direction - Outgoing edge.
 * @returns The opposite edge.
 */
export function oppositeDirection(direction: Direction): Direction {
	return { north: 'south', east: 'west', south: 'north', west: 'east' }[direction] as Direction
}

/** Generate edge openings from shared boundary coordinates.
 * @param seed - Journey seed.
 * @param region - Region coordinates.
 * @returns Four matched exits, each one tile inside the scene border.
 */
export function regionExits(seed: number, region: Region): WorldExit[] {
	return [
		{ direction: 'north', cell: { column: 4 + (worldHash(seed, 'horizontal-edge', region.x, region.y) % (campColumns - 8)), row: 1 } },
		{
			direction: 'east',
			cell: { column: campColumns - 2, row: 4 + (worldHash(seed, 'vertical-edge', region.x + 1, region.y) % (campRows - 8)) }
		},
		{
			direction: 'south',
			cell: { column: 4 + (worldHash(seed, 'horizontal-edge', region.x, region.y + 1) % (campColumns - 8)), row: campRows - 2 }
		},
		{ direction: 'west', cell: { column: 1, row: 4 + (worldHash(seed, 'vertical-edge', region.x, region.y) % (campRows - 8)) } }
	]
}

/** A deterministic Mulberry32 random stream, independent of rendering and animation.
 * @param seed - Unsigned world seed.
 * @returns A reproducible random number source.
 */
export function seededRandom(seed: number): () => number {
	let state = seed >>> 0
	return function random(): number {
		state += 0x6d2b79f5
		let value = Math.imul(state ^ (state >>> 15), 1 | state)
		value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296
	}
}

/** Check world bounds.
 * @param cell - Candidate tile.
 * @returns Whether the tile is inside the walkable border.
 */
export function inBounds(cell: Cell): boolean {
	return (
		Number.isInteger(cell.column) &&
		Number.isInteger(cell.row) &&
		cell.column > 0 &&
		cell.row > 0 &&
		cell.column < campColumns - 1 &&
		cell.row < campRows - 1
	)
}

/** Flood-search a walkable route; also powers click-to-move.
 * @param start - Starting tile.
 * @param end - Destination tile.
 * @param blocked - Impassable tiles.
 * @returns A path excluding the start, or an empty array when unreachable.
 */
export function findRoute(start: Cell, end: Cell, blocked: Set<string>): Cell[] {
	if (!inBounds(start) || !inBounds(end) || blocked.has(cellKey(end)) || blocked.has(cellKey(start))) return []
	const queue = [start]
	const parent = new Map<string, Cell | undefined>([[cellKey(start), undefined]])
	for (let index = 0; index < queue.length; index += 1) {
		const current = queue[index]
		if (cellKey(current) === cellKey(end)) {
			const path: Cell[] = []
			let step: Cell | undefined = current
			while (step && cellKey(step) !== cellKey(start)) {
				path.push(step)
				step = parent.get(cellKey(step))
			}
			return path.reverse()
		}
		for (const [dx, dy] of [
			[1, 0],
			[0, 1],
			[-1, 0],
			[0, -1]
		]) {
			const next = { column: current.column + dx, row: current.row + dy }
			const key = cellKey(next)
			if (!inBounds(next) || blocked.has(key) || parent.has(key)) continue
			parent.set(key, current)
			queue.push(next)
		}
	}
	return []
}

/** Build a complete clearing from a seed. Logical agent tiles map to new physical
 * locations, so rerolling changes the village layout without rewriting saved agents.
 * @param seed - Reproducible world seed.
 * @param theme - Sprite footprint definitions.
 * @param roster - Legacy logical home coordinates, reserved only at the origin.
 * @param region - Coordinates in the connected world.
 * @returns A connected procedural world.
 */
export function generateWorld(seed: number, theme: Theme, roster: Pick<Villager, 'tile'>[] = [], region: Region = { x: 0, y: 0 }): GeneratedWorld {
	const random = seededRandom(worldHash(seed, 'terrain', region.x, region.y))
	const definition = biomes[worldHash(seed, 'biome', region.x, region.y) % biomes.length]
	const { palette, weather } = definition
	const biome = { id: definition.id, name: definition.name, description: definition.description }
	const name =
		definition.prefixes[Math.floor(random() * definition.prefixes.length)] + definition.endings[Math.floor(random() * definition.endings.length)]
	const locations = new Map<string, Cell>()
	const reserved = new Set<string>()
	const homes = new Set<string>()
	const paths = new Set<string>()
	const objects: Placement[] = []
	const spawn = { ...playerSpawn }
	const exits = regionExits(seed, region)
	const anchors: Cell[] = [spawn]
	/** Reserve a clearing around a point.
	 * @param cell - Center tile.
	 * @param radius - Clear radius.
	 */
	function reserve(cell: Cell, radius: number): void {
		for (let y = -radius; y <= radius; y += 1)
			for (let x = -radius; x <= radius; x += 1) reserved.add(cellKey({ column: cell.column + x, row: cell.row + y }))
	}
	reserve(spawn, 3)
	for (const exit of exits) reserve(exit.cell, 2)
	/** Pick a separated anchor, with a deterministic exhaustive fallback.
	 * @param radius - Separation from other sites.
	 * @returns An unoccupied site.
	 */
	function pickSite(radius = 6.5): Cell {
		let best = { column: 5, row: 6 }
		let bestDistance = -1
		for (let attempt = 0; attempt < 300; attempt += 1) {
			const candidate = { column: 4 + Math.floor(random() * (campColumns - 8)), row: 5 + Math.floor(random() * (campRows - 9)) }
			const distance = Math.min(
				...anchors.map(function distanceFrom(anchor) {
					return Math.hypot(anchor.column - candidate.column, anchor.row - candidate.row)
				})
			)
			if (distance > bestDistance) {
				best = candidate
				bestDistance = distance
			}
			if (distance >= radius) break
		}
		anchors.push(best)
		reserve(best, 3)
		return best
	}
	/** Reserve the largest possible dwelling above a resident.
	 * @param site - Resident position.
	 */
	function reserveHome(site: Cell): void {
		for (let y = 1; y <= 2; y += 1) for (let x = -1; x <= 1; x += 1) homes.add(cellKey({ column: site.column + x, row: site.row - y }))
	}
	// The first local is visible from the arrival clearing; the rest live farther afield.
	const nearSide = random() < 0.5 ? -1 : 1
	const welcomeSite = { column: spawn.column + nearSide * 4, row: spawn.row + 1 }
	anchors.push(welcomeSite)
	reserve(welcomeSite, 3)
	const residentSites = [welcomeSite]
	for (let slot = 1; slot < 6; slot += 1) residentSites.push(pickSite(8))
	for (const site of residentSites) reserveHome(site)
	const welcomeCuriosity = { column: spawn.column - nearSide * 4, row: spawn.row - 1 }
	anchors.push(welcomeCuriosity)
	reserve(welcomeCuriosity, 3)
	const landmarkPool = [
		{ id: 'hearth', name: 'The wandering hearth', description: 'A warm fire. A good place to begin again.', sprite: 'campfire' },
		{ id: 'cache', name: 'The forgotten cache', description: 'Someone left a little wonder in the woods.', sprite: 'chest' },
		{ id: 'circle', name: 'The whispering circle', description: 'The mushrooms seem to be sharing a secret.', sprite: 'mushrooms' },
		{ id: 'garden', name: 'The wildflower sanctuary', description: 'Even the smallest things have room to bloom.', sprite: 'flowers' },
		{ id: 'beacon', name: 'The last lantern', description: 'A light for anyone who has lost their way.', sprite: 'lamp' },
		{ id: 'stone', name: 'The wishing stone', description: 'Leave a thought. Take a little courage.', sprite: 'rock' },
		{ id: 'crossroads', name: 'The crooked crossroads', description: 'All good stories start with a wrong turn.', sprite: 'sign' },
		{ id: 'picnic', name: 'The invisible picnic', description: 'Nobody is here, but everyone seems to be having fun.', sprite: 'flowers' },
		{ id: 'observatory', name: 'The grass-level observatory', description: 'The sky looks enormous from down here.', sprite: 'crystal' },
		{ id: 'library', name: 'The library of lost thoughts', description: 'A mossy stone remembers what somebody forgot.', sprite: 'rock' },
		{ id: 'postbox', name: 'The woodland post office', description: 'Letters addressed to tomorrow are welcome.', sprite: 'chest' },
		{ id: 'tiny-stage', name: 'The smallest stage', description: 'The audience is mostly flowers. Very attentive flowers.', sprite: 'mushrooms' }
	]
	const landmarks: Landmark[] = []
	for (let index = 0; index < 3; index += 1) {
		const chosen = landmarkPool.splice(Math.floor(random() * landmarkPool.length), 1)[0]
		landmarks.push({ ...chosen, ...pickSite() })
	}
	const availableCuriosities = [...curiosityPool]
	const curiosityCount = 2 + Math.floor(random() * 3)
	const effects: Curiosity['effect'][] = ['reveal-spark', 'speed-burst', 'fireflies']
	const curiosities = Array.from({ length: curiosityCount }, function curiosity(_, index) {
		const chosen = availableCuriosities.splice(Math.floor(random() * availableCuriosities.length), 1)[0]
		return {
			...chosen,
			id: `${chosen.kind}-${index}`,
			effect: effects[Math.floor(random() * effects.length)],
			...(index === 0 ? welcomeCuriosity : pickSite(5))
		}
	})
	// Legacy saved agents never reshape a foreign region or determine its resident positions.
	if (roster.length > 0 && region.x === 0 && region.y === 0) {
		const logicalCells = new Map<string, Cell>()
		for (const cell of [
			...emptyPlots,
			...roster.map(function tile(agent) {
				return agent.tile
			})
		])
			logicalCells.set(cellKey(cell), cell)
		for (const key of [...logicalCells.keys()].sort()) {
			const site = pickSite(5)
			locations.set(key, site)
			reserveHome(site)
		}
	}
	const dealer = { column: landmarks[2].column + 1, row: landmarks[2].row }
	reserve(dealer, 1)
	anchors.push(
		...exits.map(function exitCell(exit) {
			return exit.cell
		})
	)
	// Sample seeded quadratic curves, routing around reserved home footprints.
	for (let index = 1; index < anchors.length; index += 1) {
		const site = anchors[index]
		const previous = anchors.slice(0, index).sort(function nearest(a, b) {
			return Math.hypot(a.column - site.column, a.row - site.row) - Math.hypot(b.column - site.column, b.row - site.row)
		})[0]
		const control = {
			column: (site.column + previous.column) / 2 + (random() - 0.5) * 12,
			row: (site.row + previous.row) / 2 + (random() - 0.5) * 10
		}
		const steps = Math.ceil(Math.hypot(site.column - previous.column, site.row - previous.row) * 2)
		let last = site
		const route: Cell[] = [site]
		for (let step = 1; step <= steps; step += 1) {
			const t = step / steps
			const next = {
				column: Math.round((1 - t) ** 2 * site.column + 2 * (1 - t) * t * control.column + t ** 2 * previous.column),
				row: Math.round((1 - t) ** 2 * site.row + 2 * (1 - t) * t * control.row + t ** 2 * previous.row)
			}
			if (!inBounds(next) || homes.has(cellKey(next))) continue
			route.push(...findRoute(last, next, homes))
			last = next
		}
		route.push(...findRoute(last, previous, homes))
		for (const cell of route) {
			paths.add(cellKey(cell))
			reserve(cell, 1)
		}
	}

	const ponds = Array.from({ length: definition.ponds + Math.floor(random() * 2) }, function pond() {
		return {
			column: 3 + random() * (campColumns - 6),
			row: 3 + random() * (campRows - 6),
			rx: (2 + random() * 4) * definition.waterScale,
			ry: (2 + random() * 3) * definition.waterScale
		}
	})
	const patches = Array.from({ length: definition.groves }, function patch() {
		return { column: random() * campColumns, row: random() * campRows, radius: 3 + random() * 5 }
	})
	const blocked = new Set(homes)
	const ground: GroundCell[] = []
	for (let row = 0; row < campRows; row += 1)
		for (let column = 0; column < campColumns; column += 1) {
			const cell = { column, row }
			const key = cellKey(cell)
			const variation = random()
			const pondDistance = Math.min(
				...ponds.map(function distance(pond) {
					return Math.hypot((column - pond.column) / pond.rx, (row - pond.row) / pond.ry)
				})
			)
			const grove = patches.some(function contains(patch) {
				return Math.hypot(column - patch.column, row - patch.row) < patch.radius
			})
			let terrain: Terrain = grove ? 'moss' : 'grass'
			if (paths.has(key)) terrain = 'path'
			else if (!reserved.has(key) && pondDistance < 1.05 + Math.sin(column * 0.9 + row) * 0.12) {
				terrain = 'water'
				blocked.add(key)
			} else if (!reserved.has(key) && pondDistance < 1.3) terrain = 'shore'
			ground.push({ ...cell, terrain, variation })
			const border = !inBounds(cell)
			if (border) blocked.add(key)
			if (reserved.has(key) || terrain === 'water' || terrain === 'shore') continue
			const density = border ? 0.75 : definition.density * (grove ? 1.65 : 0.6)
			if (random() > density) continue
			const sprite = definition.sprites[Math.floor(random() * definition.sprites.length)]
			objects.push({ ...cell, sprite, offsetX: Math.round((random() - 0.5) * 10), offsetY: Math.round((random() - 0.5) * 6) })
			if (theme.sprites[sprite]?.footprint.width) blocked.add(key)
		}
	for (const landmark of [...landmarks, ...curiosities]) {
		objects.push({ column: landmark.column, row: landmark.row - 1, sprite: landmark.sprite })
		if (theme.sprites[landmark.sprite]?.footprint.width) blocked.add(`${landmark.column},${landmark.row - 1}`)
		if (landmark.id === 'circle')
			for (const [dx, dy] of [
				[-1, -1],
				[1, -1],
				[-2, 0],
				[2, 0]
			])
				objects.push({ column: landmark.column + dx, row: landmark.row + dy, sprite: 'mushrooms' })
	}
	// Lamps belong at home entrances; clusters replace unrelated random prop scatter.
	for (const site of [...residentSites, ...locations.values()]) objects.push({ column: site.column - 2, row: site.row, sprite: 'lamp' })
	// Pick reachable crystal sites away from spawn, without duplicates.
	const crystalCandidates = ground.filter(function candidate(cell) {
		return inBounds(cell) && !blocked.has(cellKey(cell)) && Math.hypot(cell.column - spawn.column, cell.row - spawn.row) > 3
	})
	const crystals: Cell[] = []
	const crystalCount = 6 + Math.floor(random() * 5)
	for (let attempt = 0; attempt < 1000 && crystals.length < crystalCount; attempt += 1) {
		const cell = crystalCandidates[Math.floor(random() * crystalCandidates.length)]
		if (
			crystals.some(function tooNear(other) {
				return Math.hypot(other.column - cell.column, other.row - cell.row) < 4
			})
		)
			continue
		if (findRoute(spawn, cell, blocked).length > 0) crystals.push({ column: cell.column, row: cell.row })
	}
	const quests: RegionQuest[] = [
		{
			id: 'little-wonders',
			title: 'A collector of little wonders',
			description: `Gather the ${crystals.length} wandering sparks in ${name}.`,
			kind: 'crystals',
			target: crystals.length
		},
		{
			id: 'curious-company',
			title: 'Curiosity is a compass',
			description: `Try all ${curiosities.length} peculiar encounters in this ${biome.name.toLowerCase()}.`,
			kind: 'curiosities',
			target: curiosities.length
		},
		{
			id: 'local-stories',
			title: 'Everybody has a story',
			description: 'Say hello to two locals. Ask something unexpected.',
			kind: 'friends',
			target: 2
		},
		{
			id: 'scenic-route',
			title: 'Take the scenic route',
			description: `Find the three hidden landmarks of ${name}.`,
			kind: 'discoveries',
			target: 3
		}
	]
	const quest = quests[Math.floor(random() * quests.length)]
	return {
		seed: seed >>> 0,
		region: { ...region },
		biome,
		exits,
		residentSites,
		curiosities,
		quest,
		name,
		weather,
		palette,
		ground,
		objects,
		blocked,
		homes,
		locations,
		landmarks,
		crystals,
		spawn,
		dealer
	}
}
