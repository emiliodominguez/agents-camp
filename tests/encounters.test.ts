import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultSeed } from '../shared/agents'
import { encounterId, generateResidents, generateWanderer, isEncounterKey, isLegacyStarter } from '../shared/encounters'
import { localDialogue } from '../server/harnesses/mock-session'

test('regional casts have distinct names, occupations and greetings with canonical per-slot identities', function distinctCast() {
	for (const [seed, x, y] of [
		[2, 0, 1],
		...Array.from({ length: 300 }, function region(_value, index) {
			return [index % 100, (index % 7) - 3, (index % 11) - 5]
		})
	]) {
		const cast = generateResidents(seed!, x!, y!)
		assert.equal(
			new Set(
				cast.map(function first(person) {
					return person.name.split(' ')[0]
				})
			).size,
			cast.length
		)
		assert.equal(
			new Set(
				cast.map(function title(person) {
					return person.encounter!.title
				})
			).size,
			cast.length
		)
		assert.equal(
			new Set(
				cast.map(function greeting(person) {
					return person.encounter!.greeting.split(" I'm ")[0]
				})
			).size,
			cast.length
		)
		for (const person of cast) assert.deepEqual(generateWanderer(person.encounter!.key), person)
	}
})

test('locals are reproducible, varied and conversational without a fixed starter cast', function variedLocals() {
	assert.deepEqual(defaultSeed(), [])
	const counts = new Set<number>()
	const names = new Set<string>()
	const titles = new Set<string>()
	const moods = new Set<string>()
	for (let seed = 0; seed < 100; seed++) {
		const residents = generateResidents(seed, -2, 3)
		assert.deepEqual(residents, generateResidents(seed, -2, 3))
		assert.notDeepEqual(residents, generateResidents(seed, -1, 3))
		assert.ok(residents.length >= 2 && residents.length <= 5)
		counts.add(residents.length)
		for (const person of residents) {
			assert.equal(person.toolScope, 'conversational')
			assert.equal(isLegacyStarter(person), false)
			assert.match(person.id, /^local-[a-z0-9-]+$/)
			assert.ok(person.encounter)
			names.add(person.name)
			titles.add(person.encounter.title)
			moods.add(person.encounter.mood)
			assert.equal(person.encounter.suggestions.length, 3)
		}
	}
	assert.equal(counts.size, 4)
	assert.ok(names.size > 100)
	assert.ok(titles.size >= 12)
	assert.ok(moods.size >= 6)
})

test('encounter identities validate boundaries and never collide across signed coordinates', function safeAddresses() {
	const key = { seed: 0, regionX: 0, regionY: 0, slot: 0 }
	assert.equal(isEncounterKey(key), true)
	assert.equal(isEncounterKey({ seed: 0xffffffff, regionX: -1_000_000, regionY: 1_000_000, slot: 5 }), true)
	for (const value of [
		null,
		[],
		{},
		{ ...key, seed: '0' },
		{ ...key, seed: -1 },
		{ ...key, seed: 2 ** 32 },
		{ ...key, regionX: 0.5 },
		{ ...key, regionY: Infinity },
		{ ...key, slot: 6 },
		{ ...key, persona: 'forged' }
	])
		assert.equal(isEncounterKey(value), false)
	const ids = new Set<string>()
	for (let x = -8; x <= 8; x++)
		for (let y = -8; y <= 8; y++) for (let slot = 0; slot < 6; slot++) ids.add(encounterId({ ...key, regionX: x, regionY: y, slot }))
	assert.equal(ids.size, 17 * 17 * 6)
	assert.throws(function unsafe() {
		generateWanderer({ ...key, regionX: NaN })
	}, RangeError)
})

test('only unchanged legacy starter identities are hidden', function oldCast() {
	const person = generateWanderer({ seed: 7, regionX: 0, regionY: 0, slot: 0 })
	const legacy = {
		...person,
		encounter: undefined,
		id: 'planner',
		name: 'Planner',
		persona: 'You are the Planner. You break work into clear steps and think before acting.'
	}
	assert.equal(isLegacyStarter(legacy), true)
	assert.equal(isLegacyStarter({ ...legacy, persona: 'I grow sunflowers.' }), false)
	assert.equal(isLegacyStarter({ ...legacy, name: 'Ari' }), false)
})

test('unavailable AI uses honest input-sensitive local dialogue', function offlineConversation() {
	const person = generateWanderer({ seed: 24, regionX: 1, regionY: -1, slot: 1 })
	const greeting = localDialogue(person, 'hello')
	const job = localDialogue(person, 'What is your job?', 1)
	const interest = localDialogue(person, `Tell me about ${person.encounter!.interest}.`, 2)
	const story = localDialogue(person, 'Tell me a tiny story.', 3)
	const unsupported = localDialogue(person, 'Please refactor my server.', 4)
	assert.match(greeting, /live AI is unavailable/)
	assert.ok(job.includes(person.encounter!.title))
	assert.notEqual(interest, job)
	assert.match(story, /invented tale/)
	assert.match(unsupported, /cannot properly answer that request/)
	assert.notEqual(story, localDialogue(person, 'Tell me a tiny story.', 4))
})
