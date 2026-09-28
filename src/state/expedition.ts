import { createSignal } from 'solid-js'
import {
	cellKey,
	neighboringRegion,
	oppositeDirection,
	regionKey,
	type Cell,
	type Direction,
	type GeneratedWorld,
	type Region
} from '../game/world-generator'
import { emptyPlots, seedVillagers } from '../game/world'

export type ObjectiveKind = 'crystals' | 'discoveries' | 'friends' | 'curiosities'
export interface RegionVisit extends Region {
	name?: string
	biome?: string
}
export interface Progress {
	version: 2
	seed: number
	region: Region
	entryDirection: Direction | null
	visitedRegions: RegionVisit[]
	xp: number
	crystals: string[]
	discoveries: string[]
	friends: string[]
	curiosities: string[]
	reservedSites: Cell[]
}
const storageKey = 'agents-camp:expedition-v1'
const maxRegionCoordinate = 1_000_000
const objectiveRewards: Record<ObjectiveKind, number> = { crystals: 25, discoveries: 50, friends: 25, curiosities: 40 }

/** Validate persisted or URL region coordinates.
 * @param value - Candidate coordinates.
 * @returns Whether the value is a bounded integer region.
 */
function isRegion(value: unknown): value is Region {
	if (!value || typeof value !== 'object') return false
	const region = value as Region
	return (
		Number.isInteger(region.x) &&
		Number.isInteger(region.y) &&
		Math.abs(region.x) <= maxRegionCoordinate &&
		Math.abs(region.y) <= maxRegionCoordinate
	)
}

/** Construct an empty journey at a valid region.
 * @param seed - Journey seed.
 * @param region - Starting region.
 * @returns Fresh exploration progress.
 */
function freshProgress(seed: number, region: Region = { x: 0, y: 0 }): Progress {
	return {
		version: 2,
		seed,
		region,
		entryDirection: null,
		visitedRegions: [{ ...region }],
		xp: 0,
		crystals: [],
		discoveries: [],
		friends: [],
		curiosities: [],
		reservedSites: []
	}
}

/** Read validated progress, tolerating restricted storage.
 * @returns Safe initial expedition progress.
 */
function loadProgress(): Progress {
	const query = new URLSearchParams(location.search)
	const requested = query.get('seed')
	const parsedSeed = requested !== null && /^\d{1,10}$/.test(requested) && Number(requested) <= 0xffffffff ? Number(requested) : undefined
	let saved: Partial<Progress> | null = null
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed as Partial<Progress>
	} catch {
		/* Shared seeds work without storage. */
	}
	const savedSeed = Number.isInteger(saved?.seed) && saved!.seed! >= 0 && saved!.seed! <= 0xffffffff ? saved!.seed : undefined
	const seed = parsedSeed ?? savedSeed ?? crypto.getRandomValues(new Uint32Array(1))[0]
	const requestedRegion = { x: Number(query.get('x')), y: Number(query.get('y')) }
	const sharedRegion =
		query.has('x') && query.has('y') && /^-?\d+$/.test(query.get('x')!) && /^-?\d+$/.test(query.get('y')!) && isRegion(requestedRegion)
			? requestedRegion
			: undefined
	const region = sharedRegion ?? (saved?.seed === seed && isRegion(saved.region) ? saved.region : { x: 0, y: 0 })
	const fresh = freshProgress(seed, region)
	if (saved?.seed !== seed) return fresh
	for (const kind of ['crystals', 'discoveries', 'friends', 'curiosities'] as const) {
		fresh[kind] = Array.isArray(saved[kind])
			? [
					...new Set(
						saved[kind]!.filter(function isString(value: unknown) {
							return typeof value === 'string' && value.length > 0 && value.length <= 256
						}).map(function qualify(value) {
							return saved!.version === 2 || /^-?\d+,-?\d+::/.test(value) ? value : '0,0::' + value
						})
					)
				].slice(0, 100_000)
			: []
	}
	fresh.reservedSites = Array.isArray(saved.reservedSites)
		? saved.reservedSites
				.filter(function valid(cell) {
					return cell && Number.isInteger(cell.column) && Number.isInteger(cell.row)
				})
				.slice(0, 100)
		: []
	const visits = new Map<string, RegionVisit>()
	for (const visit of Array.isArray(saved.visitedRegions) ? saved.visitedRegions : []) {
		if (!isRegion(visit)) continue
		visits.set(regionKey(visit), {
			x: visit.x,
			y: visit.y,
			...(typeof visit.name === 'string' ? { name: visit.name.slice(0, 100) } : {}),
			...(typeof visit.biome === 'string' ? { biome: visit.biome.slice(0, 100) } : {})
		})
	}
	if (saved.version !== 2) visits.set('0,0', { x: 0, y: 0 })
	if (!visits.has(regionKey(region))) visits.set(regionKey(region), { ...region })
	fresh.visitedRegions = [...visits.values()]
	fresh.entryDirection = !sharedRegion && ['north', 'east', 'south', 'west'].includes(saved.entryDirection ?? '') ? saved.entryDirection! : null
	fresh.xp =
		Number.isSafeInteger(saved.xp) && saved.xp! >= 0
			? saved.xp!
			: fresh.crystals.length * 25 + fresh.discoveries.length * 50 + fresh.friends.length * 25 + fresh.curiosities.length * 40
	return fresh
}
const [progress, setProgress] = createSignal<Progress>(loadProgress())
const [world, writeWorld] = createSignal<GeneratedWorld>()
const [playerPosition, setPlayerPosition] = createSignal({ x: 0, y: 0 })
const [toast, setToast] = createSignal('Follow any trail. Meet somebody unexpected.')
const [mapOpen, setMapOpen] = createSignal(false)
const [journalOpen, setJournalOpen] = createSignal(true)
const [helpOpen, setHelpOpen] = createSignal(false)
const [soundOn, setSoundOn] = createSignal(false)
let toastTimeout: ReturnType<typeof setTimeout> | undefined
export {
	progress,
	world,
	playerPosition,
	setPlayerPosition,
	toast,
	mapOpen,
	setMapOpen,
	journalOpen,
	setJournalOpen,
	helpOpen,
	setHelpOpen,
	soundOn,
	setSoundOn
}

/** Publish a generated region and remember its map label.
 * @param generated - The scene's current region.
 */
export function setWorld(generated: GeneratedWorld): void {
	writeWorld(generated)
	setProgress(function update(current) {
		const visits = new Map(
			current.visitedRegions.map(function entry(visit) {
				return [regionKey(visit), visit]
			})
		)
		visits.set(regionKey(generated.region), { ...generated.region, name: generated.name, biome: generated.biome.name })
		return { ...current, visitedRegions: [...visits.values()] }
	})
	persist()
}

/** Persist the current clearing's progress. */
function persist(): void {
	try {
		localStorage.setItem(storageKey, JSON.stringify(progress()))
	} catch {
		/* Gameplay works without storage. */
	}
}

// Persist an untouched first visit so reloading returns to the same clearing.
persist()
toastTimeout = setTimeout(function clearWelcome() {
	setToast('')
}, 4500)

/** Announce a world event.
 * @param message - Player-facing feedback.
 */
export function announce(message: string): void {
	setToast(message)
	clearTimeout(toastTimeout)
	toastTimeout = setTimeout(function clearToast() {
		setToast('')
	}, 4500)
}

/** Qualify an objective with its region so identical names never collide.
 * @param id - Local objective identity.
 * @param region - Region containing the objective.
 * @returns A persistent region-qualified key.
 */
export function objectiveKey(id: string, region: Region = progress().region): string {
	return `${regionKey(region)}::${id}`
}

/** Check whether an objective was completed in one region.
 * @param kind - Objective bucket.
 * @param id - Local objective identity.
 * @param region - Region containing the objective.
 * @returns Whether it is complete.
 */
export function hasObjective(kind: ObjectiveKind, id: string, region: Region = progress().region): boolean {
	return progress()[kind].includes(objectiveKey(id, region))
}

/** Read local completed IDs for the journal without counting other regions.
 * @param kind - Objective bucket.
 * @param region - Region to inspect.
 * @returns Unqualified completed IDs.
 */
export function regionProgress(kind: ObjectiveKind, region: Region = progress().region): string[] {
	const prefix = regionKey(region) + '::'
	return progress()
		[kind].filter(function local(key) {
			return key.startsWith(prefix)
		})
		.map(function localId(key) {
			return key.slice(prefix.length)
		})
}

/** Complete an objective once per region while retaining global experience.
 * @param kind - Objective bucket.
 * @param id - Local objective identity.
 * @param message - Discovery feedback.
 * @param reward - Optional experience reward for this event.
 * @returns Whether this was a new completion.
 */
export function completeObjective(kind: ObjectiveKind, id: string, message: string, reward = objectiveRewards[kind]): boolean {
	const key = objectiveKey(id)
	if (progress()[kind].includes(key)) return false
	setProgress(function update(current) {
		return { ...current, [kind]: [...current[kind], key], xp: current.xp + Math.max(0, Math.floor(Number.isFinite(reward) ? reward : 0)) }
	})
	persist()
	announce(message)
	return true
}

/** Keep shareable journey and region coordinates current. */
function updateUrl(): void {
	const url = new URL(location.href)
	url.searchParams.set('seed', String(progress().seed))
	url.searchParams.set('x', String(progress().region.x))
	url.searchParams.set('y', String(progress().region.y))
	history.replaceState(null, '', url)
}

/** Move to an adjacent region without resetting any collected experience.
 * @param direction - Outgoing edge of the current region.
 * @returns Whether the move was within the supported coordinate range.
 */
export function travel(direction: Direction): boolean {
	if (!['north', 'east', 'south', 'west'].includes(direction)) return false
	const region = neighboringRegion(progress().region, direction)
	if (!isRegion(region)) return false
	setProgress(function update(current) {
		const visitedRegions = current.visitedRegions.some(function visited(visit) {
			return regionKey(visit) === regionKey(region)
		})
			? current.visitedRegions
			: [...current.visitedRegions, { ...region }]
		return { ...current, region, entryDirection: oppositeDirection(direction), visitedRegions }
	})
	persist()
	updateUrl()
	window.dispatchEvent(new Event('camp:regenerate'))
	announce('A new trail. A whole new set of possibilities.')
	return true
}

/** Generate a new journey while retaining server agents and conversations.
 * @param seed - Optional reproducible seed.
 */
export function newClearing(seed = crypto.getRandomValues(new Uint32Array(1))[0]): void {
	setProgress(freshProgress(seed >>> 0))
	persist()
	updateUrl()
	window.dispatchEvent(new Event('camp:regenerate'))
	announce('A new journey begins. Follow your curiosity.')
}

export { newClearing as newJourney }

/** Send a command to the active scene.
 * @param action - Scene action.
 */
export function campAction(action: 'home' | 'interact'): void {
	if (action === 'home' && regionKey(progress().region) !== '0,0') {
		setProgress(function update(current) {
			const visitedRegions = current.visitedRegions.some(function origin(visit) {
				return visit.x === 0 && visit.y === 0
			})
				? current.visitedRegions
				: [...current.visitedRegions, { x: 0, y: 0 }]
			return { ...current, region: { x: 0, y: 0 }, entryDirection: null, visitedRegions }
		})
		persist()
		updateUrl()
		window.dispatchEvent(new Event('camp:regenerate'))
		announce('Back where your journey began. The world is still out there.')
		return
	}
	window.dispatchEvent(new Event(`camp:${action}`))
}

/** Keep custom home inputs stable after a legacy companion is removed.
 * @param cells - Current saved agent homes.
 * @returns Custom sites reserved for this clearing.
 */
export function rememberSites(cells: Cell[]): Cell[] {
	const standard = new Set(
		[
			...emptyPlots,
			...seedVillagers.map(function site(agent) {
				return agent.tile
			})
		].map(cellKey)
	)
	const reserved = new Map(
		progress().reservedSites.map(function entry(cell) {
			return [cellKey(cell), cell]
		})
	)
	const count = reserved.size
	for (const cell of cells) if (!standard.has(cellKey(cell))) reserved.set(cellKey(cell), cell)
	if (reserved.size !== count) {
		setProgress(function update(current) {
			return {
				...current,
				reservedSites: [...reserved.values()],
				crystals: current.crystals.filter(function foreign(key) {
					return !key.startsWith('0,0::')
				}),
				discoveries: current.discoveries.filter(function foreign(key) {
					return !key.startsWith('0,0::')
				})
			}
		})
		persist()
	}
	return [...reserved.values()]
}

/** Play a synthesized reward after the player explicitly enables sound.
 * @param high - Whether to use the discovery melody.
 */
export function playChime(high = false): void {
	if (!soundOn()) return
	const context = new AudioContext()
	for (const [index, frequency] of (high ? [523, 659, 784] : [659, 988]).entries()) {
		const oscillator = context.createOscillator()
		const gain = context.createGain()
		oscillator.type = 'sine'
		oscillator.frequency.value = frequency
		const start = context.currentTime + index * 0.09
		gain.gain.setValueAtTime(0, start)
		gain.gain.linearRampToValueAtTime(0.045, start + 0.012)
		gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3)
		oscillator.connect(gain)
		gain.connect(context.destination)
		oscillator.start(start)
		oscillator.stop(start + 0.32)
	}
	setTimeout(function closeAudio() {
		void context.close()
	}, 700)
}
