/** Shared artwork contracts; world layout belongs to the seeded generator. */
export type CharacterCategory = 'villagers' | 'archers' | 'forest'

/** Directional strips use down/side/up views; right mirrors the side strip. */
export interface CharacterSpec {
	key: string
	pathPrefix: string
	frameSize: number
	idle: { suffix: string; frames: number }
	walk: { suffix: string; frames: number }
	category: CharacterCategory
	label: string
}

/** Objects are anchored at their bottom center. */
export interface ObjectSprite {
	key: string
	path: string
	/** Zero dimensions indicate non-blocking decoration. */
	footprint: { width: number; height: number }
}

/** A sprite placement in generated world coordinates. */
export interface Placement {
	sprite: string
	column: number
	row: number
	offsetX?: number
	offsetY?: number
}

/** Original sprite catalog, independent of any particular clearing. */
export interface Theme {
	id: string
	name: string
	sprites: Record<string, ObjectSprite>
	characters: CharacterSpec[]
	backgroundColor: string
}
