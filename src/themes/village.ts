import type { CharacterSpec, ObjectSprite, Theme } from './types'

/** Define an original woodland object and its collision footprint.
 * @param key - Stable asset identifier.
 * @param width - Footprint width in tiles.
 * @param height - Footprint height in tiles.
 * @returns The sprite definition.
 */
function sprite(key: string, width = 0, height = 0): ObjectSprite {
	return { key, path: `/assets/woodland/objects/${key}.png`, footprint: { width, height } }
}
const objects = [
	sprite('house-1', 3, 2),
	sprite('house-2', 3, 2),
	sprite('tent-1', 2, 1),
	sprite('tent-2', 2, 1),
	sprite('tree-1', 1, 1),
	sprite('tree-2', 1, 1),
	sprite('bush', 1, 1),
	sprite('campfire', 1, 1),
	sprite('lamp', 1, 1),
	sprite('sign', 1, 1),
	sprite('chest', 1, 1),
	sprite('fence', 2, 1),
	sprite('mushrooms'),
	sprite('flowers'),
	sprite('rock', 1, 1),
	sprite('crystal')
]

/** Retain saved character keys while replacing every image with original artwork.
 * @param key - Persisted sprite key.
 * @param index - Generated adventurer variant.
 * @param label - Picker label.
 * @returns The directional character definition.
 */
function character(key: string, index: number, label: string): CharacterSpec {
	return {
		key,
		pathPrefix: `/assets/woodland/characters/${index}`,
		frameSize: 48,
		idle: { suffix: '_idle', frames: 1 },
		walk: { suffix: '_walk', frames: 4 },
		category: key.startsWith('archer') ? 'archers' : key.startsWith('forest') ? 'forest' : 'villagers',
		label
	}
}
export const villageTheme: Theme = {
	id: 'woodland',
	name: 'Your party',
	sprites: Object.fromEntries(
		objects.map(function entry(object) {
			return [object.key, object]
		})
	),
	characters: [
		character('citizen-1', 2, 'Stargazer'),
		character('citizen-2', 3, 'Tinkerer'),
		character('citizen-3', 4, 'Wayfinder'),
		character('citizen-4', 1, 'Trailblazer'),
		character('archer-1', 1, 'Scout'),
		character('archer-2', 4, 'Ranger'),
		character('archer-3', 3, 'Artificer'),
		character('forest-1', 4, 'Wanderer'),
		character('forest-2', 1, 'Forager'),
		character('forest-3', 2, 'Alchemist'),
		character('forest-4', 3, 'Gatherer')
	],
	backgroundColor: '#172f2b'
}
