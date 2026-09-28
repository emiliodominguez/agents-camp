import type { Villager } from './agents'

/** A resident's permanent address in a generated journey. */
export interface EncounterKey {
	seed: number
	regionX: number
	regionY: number
	slot: number
}

/** Character details shared by the world, conversation UI and server. */
export interface EncounterIdentity {
	key: EncounterKey
	title: string
	mood: string
	interest: string
	quirk: string
	greeting: string
	suggestions: string[]
}

const firstNames = [
	'Pip',
	'Marnie',
	'Clover',
	'Otis',
	'Fenn',
	'Juniper',
	'Tavi',
	'Moss',
	'Nell',
	'Roux',
	'Ivo',
	'Lumi',
	'Bram',
	'Wren',
	'Suki',
	'Pebble'
]
const surnames = [
	'Thimble',
	'Mooncup',
	'Underleaf',
	'Fable',
	'Softstep',
	'Merryweather',
	'Tangle',
	'Daybreak',
	'Kettle',
	'Wildsong',
	'Drift',
	'Button'
]
const occupations = [
	'cloud cartographer',
	'lost-sock detective',
	'mushroom musician',
	'tiny-kite engineer',
	'moonlight baker',
	'beetle librarian',
	'puddle philosopher',
	'picnic inventor',
	'whisper gardener',
	'comet collector',
	'tea alchemist',
	'wandering storyteller',
	'frog diplomat',
	'dream mechanic',
	'moss tailor',
	'sunset painter'
]
const interests = [
	'impossible maps',
	'very small adventures',
	'constellations',
	'odd inventions',
	'forest sounds',
	'forgotten stories',
	'comfort food',
	'clever riddles',
	'curious creatures',
	'unexpected friendships',
	'colour combinations',
	'making things by hand'
]
const moods = [
	'quietly curious',
	'delighted',
	'daydreaming',
	'feeling mischievous',
	'a little homesick',
	'brimming with ideas',
	'peacefully unhurried',
	'ready for an adventure'
]
const quirks = [
	'names every cloud',
	'keeps a notebook of excellent questions',
	'collects pebbles shaped like pastries',
	'greets trees like old friends',
	'carries a spoon for good luck',
	'invents a new word every morning',
	'hums when a plan comes together',
	'believes every wrong turn deserves a picnic',
	'wears mismatched lucky socks',
	'gives dramatic names to ordinary sandwiches',
	'leaves tiny thank-you notes for helpful insects',
	'judges a campsite by its echoes'
]
const greetings = [
	'Oh! A new face. I was just following a rather promising thought.',
	'You look like someone who knows a good question. Got one for me?',
	'Come sit a moment. The path will still be there after a chat.',
	'Perfect timing! I could use another imagination around here.',
	'Hello, traveller. Found anything delightfully strange today?',
	'I had a feeling someone interesting would turn up. What is on your mind?',
	'The best part of wandering is who you bump into. Hello!',
	'A small detour brought you here. Shall we make it a good one?'
]
const colors = ['#d16d42', '#47788b', '#687347', '#926180', '#b08334', '#568678']

/** Validate the complete address without coercing or accepting extra fields.
 * @param value - Untrusted address from storage or the wire.
 * @returns Whether all address fields are bounded integers.
 */
export function isEncounterKey(value: unknown): value is EncounterKey {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
	const key = value as Record<string, unknown>
	return (
		Object.keys(key).length === 4 &&
		Number.isInteger(key.seed) &&
		Number(key.seed) >= 0 &&
		Number(key.seed) <= 0xffffffff &&
		Number.isSafeInteger(key.regionX) &&
		Math.abs(Number(key.regionX)) <= 1_000_000 &&
		Number.isSafeInteger(key.regionY) &&
		Math.abs(Number(key.regionY)) <= 1_000_000 &&
		Number.isInteger(key.slot) &&
		Number(key.slot) >= 0 &&
		Number(key.slot) < 6
	)
}

/** Create a reproducible random stream independent of world-decoration draws.
 * @param value - Stable address text.
 * @returns A random number source in the interval [0, 1).
 */
function randomFrom(value: string): () => number {
	let state = 2166136261
	for (const character of value) state = Math.imul(state ^ character.charCodeAt(0), 16777619)
	return function next() {
		state += 0x6d2b79f5
		let mixed = Math.imul(state ^ (state >>> 15), state | 1)
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
	}
}

/** Select one unique vocabulary entry per regional slot using a seeded shuffle.
 * @param values - Vocabulary with at least six distinct entries.
 * @param key - Validated resident address.
 * @param category - Independent vocabulary stream name.
 * @returns This slot's entry, identical for individual and whole-cast generation.
 */
function regionalChoice(values: string[], key: EncounterKey, category: string): string {
	const random = randomFrom(`${key.seed}:${key.regionX}:${key.regionY}:${category}`)
	const shuffled = [...values]
	for (let index = shuffled.length - 1; index > 0; index--) {
		const target = Math.floor(random() * (index + 1))
		;[shuffled[index], shuffled[target]] = [shuffled[target]!, shuffled[index]!]
	}
	return shuffled[key.slot]!
}

/** Encode a signed region coordinate as a path-safe word.
 * @param value - Region coordinate.
 * @returns Its canonical base-36 representation.
 */
function coordinateId(value: number): string {
	return `${value < 0 ? 'n' : 'p'}${Math.abs(value).toString(36)}`
}

/** Build a stable, path-safe identifier with no hash collisions.
 * @param key - Validated resident address.
 * @returns The permanent resident id.
 */
export function encounterId(key: EncounterKey): string {
	if (!isEncounterKey(key)) throw new RangeError('Invalid encounter address')
	return `local-${key.seed.toString(36)}-${coordinateId(key.regionX)}-${coordinateId(key.regionY)}-${key.slot}`
}

/** Generate a person whose conversation and appearance survive revisits.
 * @param key - Address of one of the region's six possible residents.
 * @returns A conversational villager with combinatorial character details.
 */
export function generateWanderer(key: EncounterKey): Villager {
	const id = encounterId(key)
	const random = randomFrom(id)
	/** Choose a word using this resident's independent random stream.
	 * @param values - Nonempty vocabulary.
	 * @returns A selected word.
	 */
	function pick(values: string[]): string {
		return values[Math.floor(random() * values.length)]!
	}
	const name = `${regionalChoice(firstNames, key, 'first-name')} ${pick(surnames)}`
	const title = regionalChoice(occupations, key, 'occupation')
	const interest = pick(interests)
	const mood = pick(moods)
	const quirk = pick(quirks)
	const encounter: EncounterIdentity = {
		key: { ...key },
		title,
		interest,
		mood,
		quirk,
		greeting: `${regionalChoice(greetings, key, 'greeting')} I'm ${name}, the ${title}.`,
		suggestions: [
			`What is life like as a ${title}?`,
			`Tell me about ${interest}.`,
			pick(['Tell me a tiny story.', 'Give me a playful idea.', 'Where should I wander next?', 'Got a riddle for me?'])
		]
	}
	return {
		id,
		name,
		encounter,
		tile: { column: 0, row: 0 },
		sprite: `citizen-${Math.floor(random() * 4) + 1}`,
		dotColor: pick(colors),
		structure: random() > 0.5 ? 'tent-1' : 'tent-2',
		toolScope: 'conversational',
		persona:
			`You are ${name}, a ${title} in a whimsical open-world adventure. You feel ${mood}, love ${interest}, and ${quirk}. ` +
			'Speak warmly in your own voice. Be curious about the player; keep casual replies to a few sentences. ' +
			'You are happy to talk about everyday life, brainstorm, answer general questions, or help with a task. Do not funnel every conversation into coding. ' +
			'Your occupation is fictional; distinguish playful world stories from real-world facts. Do not claim to see map features or perform actions you cannot observe. ' +
			'You have no file or shell tools. Be honest about your capabilities and uncertainty.'
	}
}

/** Populate a region with two to five independently generated locals.
 * @param seed - Journey seed.
 * @param regionX - Horizontal region coordinate.
 * @param regionY - Vertical region coordinate.
 * @returns Residents in their stable site-slot order.
 */
export function generateResidents(seed: number, regionX: number, regionY: number): Villager[] {
	const base = { seed, regionX, regionY, slot: 0 }
	const random = randomFrom(`${encounterId(base)}-population`)
	const count = 2 + Math.floor(random() * 4)
	return Array.from({ length: count }, function resident(_value, slot) {
		return generateWanderer({ ...base, slot })
	})
}

const legacyStarters = [
	{ id: 'planner', name: 'Planner', persona: 'You are the Planner. You break work into clear steps and think before acting.' },
	{ id: 'builder', name: 'Builder', persona: 'You are the Builder. You are practical and eager to implement things.' },
	{ id: 'reviewer', name: 'Reviewer', persona: 'You are the Reviewer. You are careful, a little skeptical, and look for problems.' },
	{ id: 'explorer', name: 'Explorer', persona: 'You are the Explorer. You are curious and like to investigate and ask questions.' }
]

/** Identify only untouched old starter identities; never delete saved data.
 * @param agent - Persisted or generated villager.
 * @returns Whether this is an old predefined cast member.
 */
export function isLegacyStarter(agent: Villager): boolean {
	return legacyStarters.some(function matches(starter) {
		return agent.id === starter.id && agent.name === starter.name && agent.persona === starter.persona
	})
}
