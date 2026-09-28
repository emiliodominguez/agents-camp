import { test } from 'node:test'
import assert from 'node:assert/strict'
let moduleId = 0

/** Import a fresh browser state module under an isolated storage fixture.
 * @param stored - Persisted JSON, or an Error simulating denied storage.
 * @param query - Shared seed query.
 * @returns A fresh expedition module.
 */
async function loadState(stored: string | Error, query = '?seed=12345') {
	Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('http://localhost/' + query) })
	Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() })
	Object.defineProperty(globalThis, 'history', {
		configurable: true,
		value: {
			replaceState: function replaceState(_data: unknown, _title: string, url: URL) {
				Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL(url) })
			}
		}
	})
	Object.defineProperty(globalThis, 'localStorage', {
		configurable: true,
		value: {
			getItem: function getItem() {
				if (stored instanceof Error) throw stored
				return stored
			},
			setItem: function setItem(_key: string, value: string) {
				stored = value
			}
		}
	})
	moduleId += 1
	return import('../src/state/expedition.ts?fixture=' + moduleId)
}

test('shared seeds survive corrupt or denied storage', async function seedRecovery() {
	assert.equal((await loadState('{broken')).progress().seed, 12345)
	assert.equal((await loadState(new Error('Storage denied'))).progress().seed, 12345)
	assert.equal((await loadState('null', '?seed=0')).progress().seed, 0)
})

test('stored objective ids are deduplicated and invalid values discarded', async function validatedProgress() {
	const state = await loadState(JSON.stringify({ seed: 12345, crystals: ['1,2', '1,2', null], discoveries: [], friends: [] }))
	assert.deepEqual(state.progress().crystals, ['0,0::1,2'])
	assert.equal(state.progress().xp, 25)
	assert(state.hasObjective('crystals', '1,2'))
})

test('custom plot reservations survive removal and reset mismatched exploration once', async function reservations() {
	const state = await loadState(JSON.stringify({ seed: 12345, crystals: ['1,2'], discoveries: ['cache'], friends: ['planner'] }))
	const cell = { column: 31, row: 24 }
	assert.deepEqual(state.rememberSites([cell]), [cell])
	assert.deepEqual(state.progress().crystals, [])
	assert.deepEqual(state.progress().friends, ['0,0::planner'])
	assert.deepEqual(state.rememberSites([]), [cell])
})

test('travel namespaces repeated objectives and revisits retain experience and once-only rewards', async function travelAndRevisit() {
	const state = await loadState('null')
	let regenerations = 0
	window.addEventListener('camp:regenerate', function regenerated() {
		regenerations += 1
	})
	assert(state.completeObjective('crystals', '1,2', 'A spark'))
	assert(state.completeObjective('curiosities', 'song-0', 'A song', 55))
	assert.equal(state.progress().xp, 80)
	assert(state.travel('east'))
	assert.equal(regenerations, 1)
	assert.deepEqual(state.progress().region, { x: 1, y: 0 })
	assert.equal(state.progress().entryDirection, 'west')
	assert.equal(state.progress().xp, 80)
	assert.equal(state.hasObjective('crystals', '1,2'), false)
	assert.deepEqual(state.regionProgress('curiosities'), [])
	assert(state.completeObjective('crystals', '1,2', 'Another spark'))
	assert.deepEqual(state.progress().crystals, ['0,0::1,2', '1,0::1,2'])
	assert.equal(state.progress().xp, 105)
	assert(state.travel('west'))
	assert.equal(state.progress().entryDirection, 'east')
	assert.equal(state.completeObjective('curiosities', 'song-0', 'No double reward', 55), false)
	assert.deepEqual(state.regionProgress('curiosities'), ['song-0'])
	assert.equal(state.progress().xp, 105)
	assert.equal(state.progress().visitedRegions.length, 2)
	const saved = localStorage.getItem('agents-camp:expedition-v1')!
	const reloaded = await loadState(saved, '?seed=12345')
	assert.deepEqual(reloaded.progress().region, { x: 0, y: 0 })
	assert.equal(reloaded.progress().xp, 105)
	assert(reloaded.hasObjective('crystals', '1,2', { x: 1, y: 0 }))
	assert.equal(reloaded.progress().visitedRegions.length, 2)
})

test('home returns to origin and only an explicit new journey resets exploration', async function homeAndJourney() {
	const state = await loadState('null', '?seed=12345&x=-2&y=3')
	assert.deepEqual(state.progress().region, { x: -2, y: 3 })
	state.completeObjective('discoveries', 'cache', 'Found a cache')
	state.campAction('home')
	assert.deepEqual(state.progress().region, { x: 0, y: 0 })
	assert.equal(state.progress().entryDirection, null)
	assert.equal(state.progress().xp, 50)
	assert(state.hasObjective('discoveries', 'cache', { x: -2, y: 3 }))
	state.newJourney(987)
	assert.equal(state.progress().seed, 987)
	assert.equal(state.progress().xp, 0)
	assert.deepEqual(state.progress().discoveries, [])
	assert.deepEqual(state.progress().visitedRegions, [{ x: 0, y: 0 }])
	assert.equal(new URL(location.href).searchParams.get('seed'), '987')
})

test('shared region coordinates tolerate malformed storage and reject non-integer bounds', async function sharedRegions() {
	assert.deepEqual((await loadState('{broken', '?seed=0&x=-3&y=8')).progress().region, { x: -3, y: 8 })
	assert.deepEqual((await loadState('null', '?seed=0&x=0.5&y=1')).progress().region, { x: 0, y: 0 })
	assert.deepEqual((await loadState('null', '?seed=0&x=1000001&y=1')).progress().region, { x: 0, y: 0 })
	const state = await loadState('null', '?seed=0&x=1000000&y=0')
	assert.equal(state.travel('east'), false)
	assert.deepEqual(state.progress().region, { x: 1000000, y: 0 })
})

test('custom origin plot updates never erase another region’s exploration or experience', async function foreignProgress() {
	const state = await loadState('null', '?seed=12345&x=1&y=2')
	state.completeObjective('crystals', '1,2', 'A spark')
	state.completeObjective('discoveries', 'cache', 'A place')
	state.rememberSites([{ column: 31, row: 24 }])
	assert.deepEqual(state.regionProgress('crystals'), ['1,2'])
	assert.deepEqual(state.regionProgress('discoveries'), ['cache'])
	assert.equal(state.progress().xp, 75)
})
