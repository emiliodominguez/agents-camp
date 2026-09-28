import Phaser from 'phaser'
import { VillageScene } from './village-scene'

/** Boot the engine separately so the camp UI can render while Phaser loads.
 * @returns The active game instance.
 */
export function bootGame(): Phaser.Game {
	const game = new Phaser.Game({
		type: Phaser.AUTO,
		parent: 'game',
		pixelArt: true,
		backgroundColor: '#d6e9eb',
		scale: {
			mode: Phaser.Scale.RESIZE,
			autoCenter: Phaser.Scale.CENTER_BOTH,
			width: '100%',
			height: '100%'
		},
		scene: VillageScene
	})

	// Exposed for browser-based verification during development.
	if (import.meta.env.DEV) {
		;(window as unknown as { game: Phaser.Game }).game = game
	}

	return game
}
