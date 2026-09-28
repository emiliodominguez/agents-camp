/**
 * Shared region dimensions and coordinate helpers. Each region is generated
 * independently; the server owns saved conversations and companion records.
 */

import type { Villager } from '../../shared/agents'

/** Lifecycle state of a villager, surfaced as a status bubble above its sprite. */
export type AgentStatus = 'idle' | 'working' | 'talking'

/** Rendered edge length of one tile, in pixels (matches the 32px source art). */
export const tileSize = 32

/** Scene size, measured in tiles. */
export const campColumns = 56
export const campRows = 40

/** The avatar the player drives around the scene. */
export const playerSpawn = { column: 28, row: 21 }

/**
 * Where the shady arcade dealer lurks — tucked into a quiet corner of the camp.
 * Walk up and he'll whisper "pst pst…"; talk to him to boot a hidden game.
 */
export const shadyNpcSpawn = { column: 3, row: 16 }

/**
 * Compatibility export for older consumers. Adventure residents are generated
 * from the journey seed and region; there is no fixed starter cast.
 */
export const seedVillagers: Villager[] = []

/**
 * Legacy logical plot coordinates. They are reserved only when a saved roster
 * is explicitly supplied to the origin region generator.
 */
export const emptyPlots: Array<{ column: number; row: number }> = [
	{ column: 8, row: 15 },
	{ column: 17, row: 7 },
	{ column: 4, row: 14 },
	{ column: 16, row: 16 }
]

/** Distance, in pixels, within which the player can interact with someone or something. */
export const interactionRadius = tileSize * 1.6

/**
 * Convert a tile coordinate to the pixel position of that tile's centre.
 *
 * @param column - Zero-based column index.
 * @param row - Zero-based row index.
 * @returns Pixel coordinates of the tile centre.
 */
export function tileToPixel(column: number, row: number): { x: number; y: number } {
	return {
		x: column * tileSize + tileSize / 2,
		y: row * tileSize + tileSize / 2
	}
}
