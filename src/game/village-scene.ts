import Phaser from 'phaser'
import type { Villager } from '../../shared/agents'
import { generateResidents } from '../../shared/encounters'
import { Character, type Facing } from './character'
import { onAgentStatus, onRemoved, onRoster, onSpawned } from '../services/agent-client'
import {
	agentStatuses,
	chatAgent,
	doomMinimized,
	doomOpen,
	openChat,
	setNearbyAgent,
	setNearbyPlot,
	setNearbyShady,
	spawnOpen
} from '../overlay/state'
import { villagerById } from '../state/roster'
import { setResidents } from '../state/encounters'
import { skillsOpen } from '../state/skills'
import { usageOpen } from '../state/usage'
import {
	announce,
	completeObjective,
	helpOpen,
	mapOpen,
	playChime,
	progress,
	hasObjective,
	setPlayerPosition,
	setWorld,
	travel
} from '../state/expedition'
import { activeTheme } from '../themes'
import { interactionRadius, campColumns, campRows, tileSize, tileToPixel } from './world'
import { cellKey, findRoute, generateWorld, type Cell, type Curiosity, type GeneratedWorld } from './world-generator'

interface WanderState {
	home: Cell
	target?: { x: number; y: number }
	pause: number
}
interface Mote {
	image: Phaser.GameObjects.Arc
	x: number
	y: number
	phase: number
	speed: number
}

/** A seed-driven woodland. Logical agent homes project onto fresh connected layouts. */
export class VillageScene extends Phaser.Scene {
	private player!: Character
	private world!: GeneratedWorld
	private keys?: Record<string, Phaser.Input.Keyboard.Key>
	private readonly characters = new Map<string, Character>()
	private readonly wanderers = new Map<string, WanderState>()
	private readonly crystals = new Map<string, Phaser.GameObjects.Image>()
	private readonly motes: Mote[] = []
	private readonly unsubscribers: Array<() => void> = []
	private nearbyId?: string
	private nearbyCuriosity?: Curiosity
	private localResidents: Villager[] = []
	private transitioning = false
	private travelReadyAt = 0
	private speedBoostUntil = 0
	private readonly curiosityMarkers = new Map<string, Phaser.GameObjects.Arc>()
	private readonly groundTextureKey = 'active-region-ground'
	private route: Cell[] = []
	private destination?: Phaser.GameObjects.Arc
	private lastHudUpdate = 0
	private lastDust = 0
	private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

	/** Create the scene identity. */
	constructor() {
		super('village')
	}

	/** Load original sprites; terrain is drawn procedurally. */
	preload(): void {
		for (const character of activeTheme.characters)
			for (const direction of ['d', 's', 'u'])
				for (const state of ['idle', 'walk'] as const) {
					if (!this.textures.exists(character.key + '-' + direction + '-' + state))
						this.load.spritesheet(
							character.key + '-' + direction + '-' + state,
							character.pathPrefix + '/' + direction + character[state].suffix + '.png',
							{ frameWidth: character.frameSize, frameHeight: character.frameSize }
						)
				}
		for (const sprite of Object.values(activeTheme.sprites)) if (!this.textures.exists(sprite.key)) this.load.image(sprite.key, sprite.path)
	}

	/** Generate a clearing and bind live agents and controls. */
	create(): void {
		this.characters.clear()
		this.wanderers.clear()
		this.curiosityMarkers.clear()
		this.crystals.clear()
		this.motes.length = 0
		this.route = []
		this.destination = undefined
		this.lastHudUpdate = 0
		this.lastDust = 0
		this.nearbyId = undefined
		this.nearbyCuriosity = undefined
		this.transitioning = false
		this.travelReadyAt = this.time.now + 650
		this.speedBoostUntil = 0
		this.world = generateWorld(progress().seed, activeTheme, [], progress().region)
		// Locals are travellers, not fixed houses. Clear unused dwelling reservations.
		for (const key of this.world.homes) this.world.blocked.delete(key)
		this.world.homes.clear()
		setWorld(this.world)
		setNearbyAgent(undefined)
		setNearbyPlot(undefined)
		setNearbyShady(false)
		this.registerAnimations()
		this.drawGround()
		this.drawObjects()
		this.drawCrystals()
		this.drawWayfinding()
		const entry = this.entryCell()
		const spawn = tileToPixel(entry.column, entry.row)
		this.player = new Character(this, spawn.x, spawn.y, { name: 'You', texture: 'citizen-4', status: 'idle', size: 39, showStatus: false })
		this.syncCharacters()
		this.createAtmosphere()
		this.bindInput()
		this.cameras.main.setBackgroundColor(this.world.palette.deep)
		this.cameras.main.setBounds(0, 0, campColumns * tileSize, campRows * tileSize)
		this.cameras.main.startFollow(this.player, true, 0.09, 0.09)
		this.applyZoom()
		this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this)
		const scene = this
		/** Replace only the generated scene. */
		function regenerate(): void {
			scene.scene.restart()
		}
		/** Return the avatar to the central clearing. */
		function home(): void {
			const center = tileToPixel(scene.world.spawn.column, scene.world.spawn.row)
			scene.player.setPosition(center.x, center.y)
			scene.route = []
			scene.destination?.destroy()
			announce('Back at the beginning of this trail.')
		}
		/** Forward the touch interaction button. */
		function interact(): void {
			scene.interact()
		}
		window.addEventListener('camp:regenerate', regenerate)
		window.addEventListener('camp:home', home)
		window.addEventListener('camp:interact', interact)
		this.unsubscribers.push(
			onRoster(function roster() {
				scene.syncCharacters()
			}),
			onSpawned(function spawned(agent) {
				if (
					scene.localResidents.some(function current(local) {
						return local.id === agent.id
					})
				)
					scene.syncCharacters()
			}),
			onRemoved(function removed(id) {
				if (
					scene.localResidents.some(function current(local) {
						return local.id === id
					})
				)
					scene.syncCharacters()
			}),
			onAgentStatus(function status(id, state) {
				scene.characters.get(id)?.setStatus(state)
			})
		)
		this.events.once(Phaser.Scenes.Events.SHUTDOWN, function shutdown() {
			for (const off of scene.unsubscribers.splice(0)) off()
			scene.input.keyboard?.resetKeys()
			scene.tweens.killAll()
			if (scene.textures.exists(scene.groundTextureKey)) scene.textures.remove(scene.groundTextureKey)
			setResidents([])
			setNearbyAgent(undefined)
			scene.scale.off(Phaser.Scale.Events.RESIZE, scene.applyZoom, scene)
			window.removeEventListener('camp:regenerate', regenerate)
			window.removeEventListener('camp:home', home)
			window.removeEventListener('camp:interact', interact)
		})
	}

	/** Keep a comfortable view across devices. */
	private applyZoom(): void {
		this.cameras.main.setZoom(this.scale.width < 600 ? 1.3 : this.scale.width < 1000 ? 1.65 : 1.85)
	}

	/** Place arrivals two tiles inward from the paired exit.
	 * @returns A clear interior tile with no immediate transition trigger.
	 */
	private entryCell(): Cell {
		const direction = progress().entryDirection
		const exit = this.world.exits.find(function incoming(candidate) {
			return candidate.direction === direction
		})
		if (!exit) return this.world.spawn
		return {
			column: exit.cell.column + (direction === 'west' ? 2 : direction === 'east' ? -2 : 0),
			row: exit.cell.row + (direction === 'north' ? 2 : direction === 'south' ? -2 : 0)
		}
	}

	/** Register directional animation strips once. */
	private registerAnimations(): void {
		for (const character of activeTheme.characters)
			for (const direction of ['d', 's', 'u'])
				for (const state of ['idle', 'walk'] as const) {
					const key = character.key + '-' + direction + '-' + state
					if (!this.anims.exists(key))
						this.anims.create({
							key,
							frames: this.anims.generateFrameNumbers(key, { start: 0, end: character[state].frames - 1 }),
							frameRate: state === 'walk' ? 9 : 3,
							repeat: -1
						})
				}
	}

	/** Paint organic trail edges, rounded shores and seeded ground detail. */
	private drawGround(): void {
		const graphics = this.add.graphics().setDepth(-1000)
		const palette = this.world.palette
		const cells = new Map(
			this.world.ground.map(function entry(cell) {
				return [cellKey(cell), cell]
			})
		)
		graphics.fillStyle(palette.grass).fillRect(0, 0, campColumns * tileSize, campRows * tileSize)
		for (const cell of this.world.ground) {
			const x = cell.column * tileSize
			const y = cell.row * tileSize
			if (cell.terrain === 'moss') graphics.fillStyle(palette.moss, 0.45).fillRoundedRect(x - 3, y - 3, 38, 38, 10)
			if (cell.terrain === 'water') graphics.fillStyle(palette.shore).fillRoundedRect(x - 4, y - 4, 40, 40, 12)
		}
		for (const cell of this.world.ground) {
			const x = cell.column * tileSize
			const y = cell.row * tileSize
			if (cell.terrain === 'water') {
				graphics.fillStyle(palette.water).fillRoundedRect(x, y, tileSize, tileSize, 9)
				for (const [dx, dy] of [
					[1, 0],
					[0, 1]
				])
					if (cells.get(cell.column + dx + ',' + (cell.row + dy))?.terrain === 'water') {
						graphics.fillRect(x + (dx ? 16 : 0), y + (dy ? 16 : 0), 32, 32)
					}
			}
		}
		for (const cell of this.world.ground) {
			const x = cell.column * tileSize
			const y = cell.row * tileSize
			if (cell.terrain === 'path') {
				graphics.fillStyle(palette.path).fillCircle(x + 16, y + 16, 16)
				graphics.lineStyle(32, palette.path)
				for (const [dx, dy] of [
					[1, 0],
					[0, 1]
				])
					if (cells.get(cell.column + dx + ',' + (cell.row + dy))?.terrain === 'path')
						graphics.lineBetween(x + 16, y + 16, x + 16 + dx * tileSize, y + 16 + dy * tileSize)
			}
		}
		for (const cell of this.world.ground) {
			const x = cell.column * tileSize
			const y = cell.row * tileSize
			if (cell.terrain === 'water') {
				graphics.fillStyle(0xb9e0ca, 0.2).fillRect(x + 8 + cell.variation * 12, y + 12, 7, 1)
			} else if (cell.terrain === 'path') {
				graphics.fillStyle(0x695a3c, 0.2).fillRect(x + 8 + cell.variation * 14, y + 10, 2, 2)
				graphics.fillStyle(0xf1d9a0, 0.24).fillRect(x + 12, y + 8 + cell.variation * 17, 3, 1)
			} else {
				graphics.fillStyle(palette.fleck, 0.36)
				for (let i = 0; i < 2; i += 1) {
					const dx = (cell.variation * 163 + i * 11) % 29
					const dy = (cell.variation * 79 + i * 17) % 29
					graphics.fillRect(x + dx, y + dy, 1, 2 + i).fillRect(x + dx + 1, y + dy + 2, 2, 1)
				}
			}
		}
		const center = tileToPixel(this.world.spawn.column, this.world.spawn.row)
		graphics.fillStyle(palette.path, 0.95).fillCircle(center.x, center.y, 37)
		graphics.lineStyle(1, 0xe8d69a, 0.45).strokeCircle(center.x, center.y, 29)
		graphics
			.lineStyle(1, 0x6b6345, 0.45)
			.lineBetween(center.x - 15, center.y, center.x + 15, center.y)
			.lineBetween(center.x, center.y - 15, center.x, center.y + 15)
		graphics.generateTexture(this.groundTextureKey, campColumns * tileSize, campRows * tileSize)
		this.add.image(0, 0, this.groundTextureKey).setOrigin(0).setDepth(-1000)
		graphics.destroy()
	}

	/** Mark open-world trails and playful curiosities without cluttering the clearing. */
	private drawWayfinding(): void {
		const arrows = { north: '↑', east: '→', south: '↓', west: '←' }
		for (const exit of this.world.exits) {
			const point = tileToPixel(exit.cell.column, exit.cell.row)
			this.add.circle(point.x, point.y, 18, 0xfff5df, 0.2).setStrokeStyle(1, 0xfff5df, 0.7).setDepth(-1)
			this.add
				.text(point.x, point.y, arrows[exit.direction], { fontFamily: 'sans-serif', fontSize: '24px', color: '#fff9e9' })
				.setOrigin(0.5)
				.setDepth(8000)
			const x = point.x + (exit.direction === 'west' ? 48 : exit.direction === 'east' ? -48 : 0)
			const y = point.y + (exit.direction === 'north' ? 34 : exit.direction === 'south' ? -34 : 26)
			this.add
				.text(x, y, 'Keep wandering', {
					fontFamily: '"Outfit Variable", sans-serif',
					fontSize: '9px',
					color: '#263f49',
					backgroundColor: '#fff7eb',
					padding: { x: 5, y: 3 }
				})
				.setOrigin(0.5)
				.setDepth(8000)
		}
		for (const curiosity of this.world.curiosities) {
			const point = tileToPixel(curiosity.column, curiosity.row)
			const complete = hasObjective('curiosities', curiosity.id)
			const marker = this.add
				.circle(point.x, point.y, 20)
				.setStrokeStyle(1, complete ? 0xa8caba : 0xffddab, 0.8)
				.setDepth(curiosity.row - 0.1)
			this.curiosityMarkers.set(curiosity.id, marker)
		}
	}

	/** Place ecology clusters and glowing landmarks. */
	private drawObjects(): void {
		for (const placement of this.world.objects) {
			const point = tileToPixel(placement.column, placement.row)
			const image = this.add
				.image(point.x + (placement.offsetX ?? 0), point.y + tileSize / 2 + (placement.offsetY ?? 0), placement.sprite)
				.setOrigin(0.5, 1)
				.setDepth(placement.row + 0.4)
			if (placement.sprite === 'lamp' || placement.sprite === 'campfire') {
				const glow = this.add
					.circle(point.x, point.y - 10, placement.sprite === 'campfire' ? 32 : 22, 0xffdc8b, 0.09)
					.setDepth(placement.row + 0.45)
					.setBlendMode(Phaser.BlendModes.ADD)
				if (!this.reducedMotion)
					this.tweens.add({ targets: glow, alpha: 0.18, scale: 1.12, duration: 1400 + placement.column * 17, yoyo: true, repeat: -1 })
				if (placement.sprite === 'campfire' && !this.reducedMotion)
					this.tweens.add({ targets: image, scaleY: 1.05, duration: 340, yoyo: true, repeat: -1 })
			}
		}
	}

	/** Place reachable collectible sparks. */
	private drawCrystals(): void {
		for (const cell of this.world.crystals) {
			const key = cellKey(cell)
			if (hasObjective('crystals', key)) continue
			const point = tileToPixel(cell.column, cell.row)
			const image = this.add
				.image(point.x, point.y - 5, 'crystal')
				.setDisplaySize(18, 23)
				.setDepth(cell.row + 0.5)
			if (!this.reducedMotion)
				this.tweens.add({ targets: image, y: image.y - 5, duration: 1000 + cell.column * 21, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
			this.crystals.set(key, image)
		}
	}

	/** Ambient motion never changes the generated layout. */
	private createAtmosphere(): void {
		if (this.reducedMotion) return
		for (let i = 0; i < (this.world.weather === 'rain' ? 70 : 32); i += 1) {
			const x = Phaser.Math.Between(0, campColumns * tileSize)
			const y = Phaser.Math.Between(0, campRows * tileSize)
			const rain = this.world.weather === 'rain'
			const image = this.add
				.circle(x, y, rain ? 0.7 : 1.2, rain ? 0xb7dedb : this.world.weather === 'leaves' ? 0xe7b865 : 0xf2e3a2, 0.55)
				.setDepth(8000)
			if (rain) image.setScale(1, 5)
			this.motes.push({ image, x, y, phase: i * 1.7, speed: rain ? 130 + i : 5 + (i % 8) })
		}
	}

	/** Bind keyboard and click/tap pathfinding. */
	private bindInput(): void {
		this.keys = this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SHIFT') as Record<string, Phaser.Input.Keyboard.Key> | undefined
		this.input.keyboard?.disableGlobalCapture()
		const scene = this
		this.input.on('pointerdown', function pointToWalk(pointer: Phaser.Input.Pointer) {
			if (scene.isPaused()) return
			const point = scene.cameras.main.getWorldPoint(pointer.x, pointer.y)
			const cell = { column: Math.floor(point.x / tileSize), row: Math.floor(point.y / tileSize) }
			scene.route = findRoute(
				{ column: Math.floor(scene.player.x / tileSize), row: Math.floor(scene.player.y / tileSize) },
				cell,
				scene.world.blocked
			)
			scene.destination?.destroy()
			if (scene.route.length) {
				const target = tileToPixel(cell.column, cell.row)
				scene.destination = scene.add.circle(target.x, target.y, 7).setStrokeStyle(1, 0xf5dc9c, 0.9).setDepth(8001)
			}
		})
	}

	/** Determine whether a foreground panel owns input.
	 * @returns Whether movement must pause.
	 */
	private isPaused(): boolean {
		const focused = document.activeElement
		return (
			!!chatAgent() ||
			spawnOpen() ||
			skillsOpen() ||
			usageOpen() ||
			helpOpen() ||
			mapOpen() ||
			(doomOpen() && !doomMinimized()) ||
			focused instanceof HTMLInputElement ||
			focused instanceof HTMLTextAreaElement ||
			focused instanceof HTMLSelectElement
		)
	}

	/** Update movement, discoveries and atmosphere with bounded frame deltas.
	 * @param time - Scene clock.
	 * @param delta - Frame duration in milliseconds.
	 */
	override update(time: number, delta: number): void {
		if (!this.player) return
		const seconds = Math.min(delta, 40) / 1000
		for (const mote of this.motes) {
			mote.image.x = mote.x + Math.sin(time / 2500 + mote.phase) * 18
			mote.image.y = (mote.y + (time / 1000) * mote.speed) % (campRows * tileSize)
			mote.image.alpha = 0.3 + Math.sin(time / 1300 + mote.phase) * 0.2
		}
		if (!this.isPaused()) {
			this.movePlayer(seconds, time)
			this.updateProximity()
			this.checkDiscoveries()
			if (this.checkTravel()) return
			if (this.keys?.E && Phaser.Input.Keyboard.JustDown(this.keys.E)) this.interact()
		} else {
			this.player.setMotion(this.player.currentFacing, false)
			if (this.keys?.E) Phaser.Input.Keyboard.JustDown(this.keys.E)
		}
		this.updateWanderers(seconds)
		this.player.syncOverlay()
		for (const character of this.characters.values()) character.syncOverlay()
		if (time - this.lastHudUpdate > 100) {
			setPlayerPosition({ x: this.player.x, y: this.player.y })
			this.lastHudUpdate = time
		}
	}

	/** Move using normalized input or a planned route.
	 * @param seconds - Capped frame seconds.
	 * @param time - Scene time for dust throttling.
	 */
	private movePlayer(seconds: number, time: number): void {
		const keys = this.keys
		let dx = Number(!!(keys?.D.isDown || keys?.RIGHT.isDown)) - Number(!!(keys?.A.isDown || keys?.LEFT.isDown))
		let dy = Number(!!(keys?.S.isDown || keys?.DOWN.isDown)) - Number(!!(keys?.W.isDown || keys?.UP.isDown))
		let step = (keys?.SHIFT.isDown ? 185 : 110) * (time < this.speedBoostUntil ? 1.6 : 1) * seconds
		if (dx || dy) {
			this.route = []
			this.destination?.destroy()
		} else if (this.route.length) {
			const next = tileToPixel(this.route[0].column, this.route[0].row)
			dx = next.x - this.player.x
			dy = next.y - this.player.y
			const distance = Math.hypot(dx, dy)
			if (distance <= step) {
				step = distance
				this.route.shift()
				if (!this.route.length) this.destination?.destroy()
			}
		}
		if (!dx && !dy) {
			this.player.setMotion(this.player.currentFacing, false)
			return
		}
		const facing: Facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'
		this.player.setMotion(facing, true)
		const length = Math.hypot(dx, dy)
		const nextX = Phaser.Math.Clamp(this.player.x + (dx / length) * step, tileSize, (campColumns - 1) * tileSize - 1)
		const nextY = Phaser.Math.Clamp(this.player.y + (dy / length) * step, tileSize, (campRows - 1) * tileSize - 1)
		if (!this.isBlocked(nextX, this.player.y)) this.player.x = nextX
		if (!this.isBlocked(this.player.x, nextY)) this.player.y = nextY
		this.player.setDepth(this.player.y / tileSize + 0.5)
		if (!this.reducedMotion && time - this.lastDust > 140) {
			const dust = this.add.circle(this.player.x, this.player.y + 13, 2, 0xe3d3a0, 0.3).setDepth(this.player.depth - 0.1)
			this.tweens.add({
				targets: dust,
				alpha: 0,
				y: dust.y - 5,
				duration: 450,
				onComplete: function removeDust() {
					dust.destroy()
				}
			})
			this.lastDust = time
		}
	}

	/** Test generated collision cells.
	 * @param x - World pixel x.
	 * @param y - World pixel y.
	 * @returns Whether movement is blocked.
	 */
	private isBlocked(x: number, y: number): boolean {
		return this.world.blocked.has(Math.floor(x / tileSize) + ',' + Math.floor(y / tileSize))
	}

	/** Find the nearest interaction target for the DOM and sprite cues. */
	private updateProximity(): void {
		let nearest: string | undefined
		let distance = interactionRadius
		for (const [id, character] of this.characters) {
			const candidate = Phaser.Math.Distance.BetweenPoints(this.player, character)
			if (candidate < distance) {
				nearest = id
				distance = candidate
			}
		}
		this.nearbyId = nearest
		this.nearbyCuriosity = undefined
		if (!nearest) {
			for (const curiosity of this.world.curiosities) {
				const point = tileToPixel(curiosity.column, curiosity.row)
				const candidate = Phaser.Math.Distance.BetweenPoints(this.player, point)
				if (candidate < distance) {
					this.nearbyCuriosity = curiosity
					distance = candidate
				}
			}
		}
		setNearbyAgent(nearest)
		for (const [id, character] of this.characters) character.setHighlighted(id === nearest)
		for (const [id, marker] of this.curiosityMarkers) marker.setAlpha(id === this.nearbyCuriosity?.id ? 1 : 0.45)
	}

	/** Talk to a local or play with the nearest curiosity. */
	private interact(): void {
		if (this.isPaused()) return
		this.updateProximity()
		if (this.nearbyId) {
			this.route = []
			this.destination?.destroy()
			openChat(this.nearbyId)
			return
		}
		const curiosity = this.nearbyCuriosity
		if (!curiosity) return
		if (!completeObjective('curiosities', curiosity.id, curiosity.outcome + ' · +' + curiosity.reward + ' XP', curiosity.reward)) {
			announce(curiosity.outcome)
			return
		}
		this.curiosityMarkers.get(curiosity.id)?.setStrokeStyle(1, 0xa8caba, 0.65)
		playChime(true)
		this.playCuriosity(curiosity)
	}

	/** Give each curiosity a visible, useful reward beyond its story.
	 * @param curiosity - Newly completed world interaction.
	 */
	private playCuriosity(curiosity: Curiosity): void {
		if (curiosity.effect === 'speed-burst') {
			this.speedBoostUntil = this.time.now + 12_000
			announce(curiosity.outcome + ' · Light feet for 12 seconds!')
		} else if (curiosity.effect === 'reveal-spark') {
			const player = this.player
			const nearest = [...this.crystals.values()].sort(function distance(a, b) {
				return Phaser.Math.Distance.BetweenPoints(player, a) - Phaser.Math.Distance.BetweenPoints(player, b)
			})[0]
			if (nearest) {
				this.route = findRoute(
					{ column: Math.floor(player.x / tileSize), row: Math.floor(player.y / tileSize) },
					{ column: Math.floor(nearest.x / tileSize), row: Math.floor((nearest.y + 5) / tileSize) },
					this.world.blocked
				)
				this.destination?.destroy()
				this.destination = this.add.circle(nearest.x, nearest.y, 17).setStrokeStyle(2, 0xffddab).setDepth(8001)
				announce(curiosity.outcome + ' · Follow the trail to a hidden spark.')
			}
		}
		const point = tileToPixel(curiosity.column, curiosity.row)
		for (let index = 0; index < (this.reducedMotion ? 4 : 18); index += 1) {
			const angle = (index * Math.PI * 2) / 18
			const mote = this.add.circle(point.x + Math.cos(angle) * 12, point.y + Math.sin(angle) * 12, 2, 0xffdf9e, 0.9).setDepth(8002)
			this.tweens.add({
				targets: mote,
				x: mote.x + (this.reducedMotion ? 0 : Math.cos(angle) * 80),
				y: mote.y + (this.reducedMotion ? 0 : Math.sin(angle) * 80 - 30),
				alpha: 0,
				duration: this.reducedMotion ? 600 : 1800,
				onComplete: function removeMote() {
					mote.destroy()
				}
			})
		}
	}

	/** Cross a trail endpoint, leaving enough time and space for a safe arrival.
	 * @returns Whether a region transition was started.
	 */
	private checkTravel(): boolean {
		if (this.transitioning || this.time.now < this.travelReadyAt) return false
		for (const exit of this.world.exits) {
			const point = tileToPixel(exit.cell.column, exit.cell.row)
			if (Phaser.Math.Distance.BetweenPoints(this.player, point) > 19) continue
			this.transitioning = true
			this.route = []
			this.input.keyboard?.resetKeys()
			if (!travel(exit.direction)) {
				this.transitioning = false
				announce('The trail loops back here. Try another direction.')
				return false
			}
			return true
		}
		return false
	}

	/** Collect sparks and reveal landmarks through exploration. */
	private checkDiscoveries(): void {
		for (const [key, image] of this.crystals)
			if (Phaser.Math.Distance.BetweenPoints(this.player, image) < 27) {
				if (completeObjective('crystals', key, '+25 XP · A little spark of possibility.')) playChime()
				this.tweens.killTweensOf(image)
				image.destroy()
				this.crystals.delete(key)
			}
		for (const landmark of this.world.landmarks) {
			const point = tileToPixel(landmark.column, landmark.row)
			if (
				Phaser.Math.Distance.BetweenPoints(this.player, point) < 65 &&
				completeObjective('discoveries', landmark.id, 'Discovered ' + landmark.name.toLowerCase() + ' · +50 XP')
			)
				playChime(true)
		}
	}

	/** Reconcile only this region's locals; saved companions never reshape terrain. */
	private syncCharacters(): void {
		const scene = this
		const { seed, region } = this.world
		const next = generateResidents(seed, region.x, region.y).map(function positioned(generated) {
			const saved = villagerById(generated.id)
			return { ...generated, ...saved, encounter: generated.encounter, tile: { ...scene.world.residentSites[generated.encounter!.key.slot] } }
		})
		for (const local of next) {
			const previous = this.localResidents.find(function matches(candidate) {
				return candidate.id === local.id
			})
			if (previous && (previous.name !== local.name || previous.sprite !== local.sprite)) this.removeCharacter(local.id)
			this.addCharacter(local)
		}
		this.localResidents = next
		setResidents(next)
	}

	/** Add a local at their generated encounter slot.
	 * @param agent - Positioned local, including persisted editable details.
	 */
	private addCharacter(agent: Villager): void {
		if (this.characters.has(agent.id)) return
		const site = agent.tile
		const point = tileToPixel(site.column, site.row)
		const texture = activeTheme.characters.some(function matches(spec) {
			return spec.key === agent.sprite
		})
			? agent.sprite
			: 'citizen-1'
		const character = new Character(this, point.x, point.y, { name: agent.name, texture, status: agentStatuses()[agent.id] ?? 'idle', size: 39 })
		character.setDepth(site.row + 0.5)
		this.characters.set(agent.id, character)
		this.wanderers.set(agent.id, { home: site, pause: 1 + agent.encounter!.key.slot * 0.7 })
	}

	/** Remove a local and their floating labels.
	 * @param id - Resident identity.
	 */
	private removeCharacter(id: string): void {
		this.characters.get(id)?.destroy()
		this.characters.delete(id)
		this.wanderers.delete(id)
	}

	/** Let villagers explore locally and stop when approached.
	 * @param seconds - Capped frame duration.
	 */
	private updateWanderers(seconds: number): void {
		for (const [id, state] of this.wanderers) {
			const character = this.characters.get(id)!
			if (chatAgent()?.id === id || this.nearbyId === id) {
				character.setMotion('down', false)
				state.target = undefined
				continue
			}
			if (!state.target) {
				state.pause -= seconds
				if (state.pause > 0) continue
				const home = tileToPixel(state.home.column, state.home.row)
				const target = { x: home.x + (Math.random() - 0.5) * 100, y: home.y + Math.random() * 40 }
				if (!this.isBlocked(target.x, target.y)) state.target = target
				state.pause = 2 + Math.random() * 4
				continue
			}
			const dx = state.target.x - character.x
			const dy = state.target.y - character.y
			const distance = Math.hypot(dx, dy)
			const step = 27 * seconds
			if (distance < step) {
				state.target = undefined
				character.setMotion(character.currentFacing, false)
				continue
			}
			const x = character.x + (dx / distance) * step
			const y = character.y + (dy / distance) * step
			if (this.isBlocked(x, y)) {
				state.target = undefined
				character.setMotion(character.currentFacing, false)
				continue
			}
			character.setPosition(x, y)
			character.setDepth(y / tileSize + 0.5)
			character.setMotion(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down', true)
		}
	}
}
