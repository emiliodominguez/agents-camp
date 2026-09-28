import { createMemo, createSignal, For, onCleanup, onMount, Show, type JSX } from 'solid-js'
import compass from '@phosphor-icons/core/assets/light/compass-light.svg?raw'
import map from '@phosphor-icons/core/assets/light/map-trifold-light.svg?raw'
import book from '@phosphor-icons/core/assets/light/book-open-light.svg?raw'
import people from '@phosphor-icons/core/assets/light/users-light.svg?raw'
import spark from '@phosphor-icons/core/assets/light/sparkle-light.svg?raw'
import shuffle from '@phosphor-icons/core/assets/light/shuffle-light.svg?raw'
import sound from '@phosphor-icons/core/assets/light/speaker-high-light.svg?raw'
import mute from '@phosphor-icons/core/assets/light/speaker-slash-light.svg?raw'
import help from '@phosphor-icons/core/assets/light/question-light.svg?raw'
import close from '@phosphor-icons/core/assets/light/x-light.svg?raw'
import { activeTheme } from '../themes'
import { campColumns, campRows, interactionRadius, tileSize } from '../game/world'
import { cellKey, type Direction, type Terrain } from '../game/world-generator'
import { rosterCollapsed, setRosterCollapsed, villagerById } from '../state/roster'
import { residents } from '../state/encounters'
import { skillsOpen } from '../state/skills'
import { usageOpen } from '../state/usage'
import {
	announce,
	campAction,
	hasObjective,
	helpOpen,
	journalOpen,
	mapOpen,
	newJourney,
	playerPosition,
	progress,
	regionProgress,
	setHelpOpen,
	setJournalOpen,
	setMapOpen,
	setSoundOn,
	soundOn,
	toast,
	travel,
	world
} from '../state/expedition'
import { agentConnectionState, chatAgent, doomOpen, doomMinimized, nearbyAgent, openChat, openDoom, spawnOpen } from './state'
import styles from './game-hud.module.scss'

const icons = { compass, map, book, people, spark, shuffle, sound, mute, help, close }
const directions: Direction[] = ['north', 'east', 'south', 'west']

/** Render an official Phosphor Light asset.
 * @param props - Icon name and optional size.
 * @returns A decorative icon inheriting the text colour.
 */
function Icon(props: { name: keyof typeof icons; size?: number }): JSX.Element {
	return (
		<span
			class={styles['icon']}
			style={{ width: `${props.size ?? 22}px`, height: `${props.size ?? 22}px` }}
			innerHTML={icons[props.name]}
			aria-hidden="true"
		/>
	)
}

/** Native modal with focus trapping and restoration.
 * @param props - Title, content and dismissal.
 * @returns The modal surface.
 */
function GameDialog(props: { title: string; onClose: () => void; children: JSX.Element }): JSX.Element {
	let dialog!: HTMLDialogElement
	const opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
	onMount(function open() {
		dialog.showModal()
	})
	onCleanup(function restore() {
		dialog.close()
		opener?.focus()
	})
	return (
		<dialog
			ref={dialog}
			class={styles['dialog']}
			aria-label={props.title}
			onCancel={props.onClose}
			onClick={function backdrop(event) {
				if (event.target === dialog) props.onClose()
			}}
		>
			<header>
				<div>
					<span class={styles['eyebrow']}>A little further, a little stranger</span>
					<h2>{props.title}</h2>
				</div>
				<button class={styles['icon-button']} type="button" onClick={props.onClose} aria-label="Close dialog">
					<Icon name="close" />
				</button>
			</header>
			{props.children}
		</dialog>
	)
}

/** Group terrain into five SVG paths, with live exploration markers.
 * @returns The current region map.
 */
function RegionMap(): JSX.Element {
	const terrain = createMemo(function paths() {
		const current = world()
		if (!current) return []
		const paths = new Map<Terrain, string>()
		for (const cell of current.ground) paths.set(cell.terrain, (paths.get(cell.terrain) ?? '') + `M${cell.column} ${cell.row}h1.05v1.05h-1.05Z`)
		return [...paths].map(function group([kind, d]) {
			return { kind, d, fill: '#' + current.palette[kind].toString(16).padStart(6, '0') }
		})
	})
	return (
		<svg
			class={styles['map-art']}
			viewBox={`0 0 ${campColumns} ${campRows}`}
			role="img"
			aria-label="Region map showing you, locals, sparks, curiosities and trail exits"
		>
			<For each={terrain()}>
				{function path(group) {
					return <path d={group.d} fill={group.fill} data-terrain={group.kind} />
				}}
			</For>
			<For each={residents()}>
				{function resident(agent) {
					return <circle cx={agent.tile.column + 0.5} cy={agent.tile.row + 0.5} r=".75" fill="#f5f7ef" stroke="#233d4d" stroke-width=".2" />
				}}
			</For>
			<For each={world()?.crystals}>
				{function crystal(cell) {
					return (
						<Show when={!hasObjective('crystals', cellKey(cell))}>
							<path d={`M${cell.column + 0.5} ${cell.row}l.5.5-.5.5-.5-.5Z`} fill="#f8d87c" />
						</Show>
					)
				}}
			</For>
			<For each={world()?.curiosities}>
				{function curiosity(site) {
					return (
						<circle
							cx={site.column + 0.5}
							cy={site.row + 0.5}
							r=".5"
							fill={hasObjective('curiosities', site.id) ? '#233d4d' : '#e6a06f'}
						/>
					)
				}}
			</For>
			<For each={world()?.exits}>
				{function exit(site) {
					return <rect x={site.cell.column} y={site.cell.row} width="1" height="1" fill="#fff" />
				}}
			</For>
			<circle cx={playerPosition().x / tileSize} cy={playerPosition().y / tileSize} r="1.5" fill="#ffffff40" />
			<circle cx={playerPosition().x / tileSize} cy={playerPosition().y / tileSize} r=".65" fill="#fff" stroke="#233d4d" stroke-width=".3" />
		</svg>
	)
}

/** Plot visited regions in their actual relative positions.
 * @returns A spatial record of this journey.
 */
function JourneyMap(): JSX.Element {
	const bounds = createMemo(function extent() {
		const visited = progress().visitedRegions
		const xs = visited.map(function x(region) {
			return region.x
		})
		const ys = visited.map(function y(region) {
			return region.y
		})
		return {
			x: Math.min(...xs) - 1,
			y: Math.min(...ys) - 1,
			width: Math.max(...xs) - Math.min(...xs) + 3,
			height: Math.max(...ys) - Math.min(...ys) + 3
		}
	})
	return (
		<svg
			class={styles['journey-map']}
			viewBox={`${bounds().x * 40} ${bounds().y * 40} ${bounds().width * 40} ${bounds().height * 40}`}
			role="img"
			aria-label={`${progress().visitedRegions.length} visited regions. Current region ${progress().region.x}, ${progress().region.y}.`}
		>
			<For each={progress().visitedRegions}>
				{function region(visit) {
					const current = function current() {
						return visit.x === progress().region.x && visit.y === progress().region.y
					}
					return (
						<g>
							<title>
								{visit.name ?? 'Explored region'} ({visit.x}, {visit.y})
							</title>
							<rect
								x={visit.x * 40 - 16}
								y={visit.y * 40 - 16}
								width="32"
								height="32"
								rx="7"
								fill={current() ? 'var(--accent)' : 'var(--surface-active)'}
								stroke="var(--panel-border)"
							/>
							<text
								x={visit.x * 40}
								y={visit.y * 40 + 3}
								text-anchor="middle"
								fill={current() ? '#233d4d' : 'var(--text)'}
								font-size="8"
							>
								{visit.x},{visit.y}
							</text>
						</g>
					)
				}}
			</For>
		</svg>
	)
}

/** Floating controls, local people and contextual discoveries.
 * @returns The complete adventure HUD.
 */
export function GameHud(): JSX.Element {
	const [localsOpen, setLocalsOpen] = createSignal(false)
	const level = createMemo(function rank() {
		return Math.floor(progress().xp / 150) + 1
	})
	const completed = createMemo(function currentObjectives() {
		const current = world()
		const available = {
			friends: residents().map(function resident(agent) {
				return agent.id
			}),
			crystals: current?.crystals.map(cellKey) ?? [],
			curiosities:
				current?.curiosities.map(function curiosity(site) {
					return site.id
				}) ?? [],
			discoveries:
				current?.landmarks.map(function landmark(site) {
					return site.id
				}) ?? []
		}
		const counts = { friends: 0, crystals: 0, curiosities: 0, discoveries: 0 }
		for (const kind of ['friends', 'crystals', 'curiosities', 'discoveries'] as const) {
			const recorded = new Set(regionProgress(kind))
			counts[kind] = available[kind].filter(function visited(id) {
				return recorded.has(id)
			}).length
		}
		return counts
	})
	const curiosity = createMemo(function nearbyCuriosity() {
		const player = playerPosition()
		return world()
			?.curiosities.filter(function inReach(site) {
				return Math.hypot((site.column + 0.5) * tileSize - player.x, (site.row + 0.5) * tileSize - player.y) <= interactionRadius
			})
			.sort(function closest(a, b) {
				return (
					Math.hypot((a.column + 0.5) * tileSize - player.x, (a.row + 0.5) * tileSize - player.y) -
					Math.hypot((b.column + 0.5) * tileSize - player.x, (b.row + 0.5) * tileSize - player.y)
				)
			})[0]
	})
	/** Prevent navigation while another task surface owns attention.
	 * @returns Whether another overlay is active.
	 */
	function busy(): boolean {
		return !!chatAgent() || spawnOpen() || skillsOpen() || usageOpen() || (doomOpen() && !doomMinimized()) || !rosterCollapsed()
	}
	/** Close the map before moving to an adjacent region.
	 * @param direction - Outgoing edge.
	 */
	function go(direction: Direction): void {
		if (busy()) return
		setMapOpen(false)
		setLocalsOpen(false)
		travel(direction)
	}
	/** Toggle a supporting surface without interrupting conversations.
	 * @param kind - HUD destination.
	 */
	function open(kind: 'map' | 'journal' | 'locals' | 'companions' | 'help'): void {
		if (busy() && kind !== 'companions') return
		if (kind === 'map') setMapOpen(true)
		if (kind === 'journal') setJournalOpen(!journalOpen())
		if (kind === 'locals') setLocalsOpen(!localsOpen())
		if (kind === 'companions') {
			setLocalsOpen(false)
			setRosterCollapsed(!rosterCollapsed())
		}
		if (kind === 'help') setHelpOpen(true)
	}
	/** Respect editable fields and native dialog keyboard behavior.
	 * @param event - Keyboard shortcut.
	 */
	function shortcuts(event: KeyboardEvent): void {
		if (
			(event.target instanceof HTMLElement && (event.target.matches('input,textarea,select') || event.target.isContentEditable)) ||
			event.metaKey ||
			event.ctrlKey ||
			event.altKey ||
			event.repeat ||
			busy() ||
			helpOpen()
		)
			return
		if (event.key.toLowerCase() === 'm') {
			event.preventDefault()
			setMapOpen(!mapOpen())
		}
		if (mapOpen()) return
		if (event.key.toLowerCase() === 'j') open('journal')
		if (event.key.toLowerCase() === 'p') open('locals')
		if (event.key === '?') open('help')
	}
	onMount(function mount() {
		window.addEventListener('keydown', shortcuts)
		if (matchMedia('(max-width: 767px)').matches) setJournalOpen(false)
	})
	onCleanup(function cleanup() {
		window.removeEventListener('keydown', shortcuts)
	})
	/** Copy a shareable seed and region link. */
	async function share(): Promise<void> {
		const url = new URL(location.href)
		url.searchParams.set('seed', String(progress().seed))
		url.searchParams.set('x', String(progress().region.x))
		url.searchParams.set('y', String(progress().region.y))
		try {
			await navigator.clipboard.writeText(url.href)
			announce('Journey link copied. Meet me along the trail.')
		} catch {
			announce(`Journey ${progress().seed}, region ${progress().region.x}, ${progress().region.y}.`)
		}
	}
	return (
		<div class={styles['hud']}>
			<header class={styles['location']}>
				<span class={styles['brand']}>
					<Icon name="compass" size={24} /> agentscamp
				</span>
				<h1>{world()?.name ?? 'Scouting…'}</h1>
				<p>
					{world()?.biome.name ?? 'A world is taking shape'}{' '}
					<span>
						{progress().region.x}, {progress().region.y}
					</span>
				</p>
				<button
					type="button"
					class={styles['population']}
					onClick={function meet() {
						open('locals')
					}}
					disabled={busy()}
					aria-expanded={localsOpen()}
				>
					<span class={styles['faces']}>
						<For each={residents().slice(0, 3)}>
							{function face(agent) {
								return (
									<img
										src={`${
											activeTheme.characters.find(function match(spec) {
												return spec.key === agent.sprite
											})?.pathPrefix
										}/d_idle.png`}
										alt=""
									/>
								)
							}}
						</For>
					</span>{' '}
					{residents().length} people to meet
				</button>
			</header>
			<div class={styles['north-east']}>
				<button
					class={styles['minimap']}
					type="button"
					aria-label="Open world map"
					disabled={busy()}
					onClick={function showMap() {
						open('map')
					}}
				>
					<RegionMap />
					<span>
						<Icon name="map" size={16} /> {progress().visitedRegions.length} explored <kbd>M</kbd>
					</span>
				</button>
				<div class={styles['experience']}>
					<Icon name="spark" size={16} />
					<strong>{progress().xp} XP</strong>
					<span>Level {level()}</span>
				</div>
			</div>
			<Show when={localsOpen() && !busy()}>
				<aside class={styles['locals']} aria-label="People in this region">
					<header>
						<h2>Good company</h2>
						<button
							type="button"
							class={styles['icon-button']}
							aria-label="Close people"
							onClick={function closePeople() {
								setLocalsOpen(false)
							}}
						>
							<Icon name="close" size={18} />
						</button>
					</header>
					<p>Everyone has a different story. Ask anything.</p>
					<For each={residents()}>
						{function local(generated) {
							const agent = function agent() {
								return villagerById(generated.id) ?? generated
							}
							const sprite = activeTheme.characters.find(function spec(character) {
								return character.key === generated.sprite
							})
							return (
								<button
									class={styles['local']}
									type="button"
									aria-label={`Talk to ${agent().name}`}
									onClick={function talk() {
										setLocalsOpen(false)
										openChat(generated.id)
									}}
								>
									<img src={`${sprite?.pathPrefix}/d_idle.png`} alt="" />
									<span>
										<strong>{agent().name}</strong>
										<small>{agent().encounter?.title}</small>
									</span>
									<span aria-hidden="true">↗</span>
								</button>
							)
						}}
					</For>
				</aside>
			</Show>
			<Show when={journalOpen() && !busy()}>
				<aside class={styles['journal']} aria-label="Adventure journal">
					<header>
						<span class={styles['eyebrow']}>A little invitation</span>
						<button
							type="button"
							class={styles['icon-button']}
							aria-label="Close journal"
							onClick={function closeJournal() {
								setJournalOpen(false)
							}}
						>
							<Icon name="close" size={16} />
						</button>
					</header>
					<h2>{world()?.quest.title}</h2>
					<p>{world()?.quest.description}</p>
					<div class={styles['quest-count']}>
						<Icon name="spark" size={18} />
						<strong>
							{Math.min(completed()[world()?.quest.kind ?? 'crystals'], world()?.quest.target ?? 0)} / {world()?.quest.target ?? 0}
						</strong>
						<span>
							{world()?.quest.kind === 'friends'
								? 'connections'
								: world()?.quest.kind === 'curiosities'
									? 'curiosities'
									: world()?.quest.kind === 'discoveries'
										? 'landmarks'
										: 'sparks'}
						</span>
					</div>
					<small>
						{completed().crystals}/{world()?.crystals.length ?? 0} sparks here{' '}
						<span>
							{completed().curiosities}/{world()?.curiosities.length ?? 0} curiosities
						</span>
					</small>
				</aside>
			</Show>
			<Show when={toast()}>
				<div class={styles['toast']} role="status">
					<Icon name="spark" size={18} />
					{toast()}
				</div>
			</Show>
			<Show when={!busy() && !mapOpen() && !helpOpen() && (nearbyAgent() || curiosity())}>
				<button
					class={styles['interaction']}
					type="button"
					onClick={function interact() {
						campAction('interact')
					}}
				>
					<kbd>E</kbd>
					<span>{nearbyAgent() ? `Talk to ${nearbyAgent()!.name}` : curiosity()!.action}</span>
					<small>or tap</small>
				</button>
			</Show>
			<footer class={styles['bottom']}>
				<span class={styles['movement']}>
					WASD or arrows to wander <small>Shift to run · tap the ground to walk</small>
				</span>
				<nav class={styles['toolbar']} aria-label="Adventure tools">
					<For
						each={
							[
								{ name: 'map', label: 'Map', icon: 'map' },
								{ name: 'journal', label: 'Journal', icon: 'book' },
								{ name: 'locals', label: 'People', icon: 'people' },
								{ name: 'companions', label: 'Companions', icon: 'compass' },
								{ name: 'help', label: 'Help', icon: 'help' }
							] as const
						}
					>
						{function tool(item) {
							return (
								<button
									type="button"
									disabled={busy() && item.name !== 'companions'}
									onClick={function show() {
										open(item.name)
									}}
									aria-pressed={
										item.name === 'journal'
											? journalOpen()
											: item.name === 'locals'
												? localsOpen()
												: item.name === 'companions'
													? !rosterCollapsed()
													: undefined
									}
								>
									<Icon name={item.icon} />
									<span>{item.label}</span>
								</button>
							)
						}}
					</For>
				</nav>
				<div class={styles['utility']}>
					<button
						class={styles['icon-button']}
						type="button"
						onClick={function audio() {
							setSoundOn(!soundOn())
						}}
						aria-label={soundOn() ? 'Mute sounds' : 'Enable sounds'}
						aria-pressed={soundOn()}
					>
						<Icon name={soundOn() ? 'sound' : 'mute'} />
					</button>
					<span
						class={styles['connection']}
						data-connected={agentConnectionState() === 'connected'}
						title={agentConnectionState() === 'connected' ? 'Conversation server connected' : 'Reconnecting to conversation server'}
						aria-label={agentConnectionState() === 'connected' ? 'Connected' : 'Reconnecting'}
					/>
				</div>
			</footer>
			<Show when={mapOpen()}>
				<GameDialog
					title="There is more out there."
					onClose={function closeMap() {
						setMapOpen(false)
					}}
				>
					<div class={styles['maps']}>
						<section>
							<h3>{world()?.name}</h3>
							<RegionMap />
							<p class={styles['map-legend']}>White: you & people. Gold: sparks. Apricot: curiosities.</p>
						</section>
						<section>
							<h3>Your wandering so far</h3>
							<JourneyMap />
							<p>
								{progress().visitedRegions.length} {progress().visitedRegions.length === 1 ? 'region' : 'regions'} explored. Every
								edge leads somewhere new.
							</p>
						</section>
					</div>
					<div class={styles['travel']} aria-label="Travel to an adjacent region">
						<For each={directions}>
							{function direction(side) {
								return (
									<button
										type="button"
										disabled={busy()}
										onClick={function journey() {
											go(side)
										}}
									>
										Travel {side}
										<span aria-hidden="true">
											{side === 'north' ? '↑' : side === 'east' ? '→' : side === 'south' ? '↓' : '←'}
										</span>
									</button>
								)
							}}
						</For>
					</div>
					<div class={styles['map-actions']}>
						<button
							type="button"
							disabled={busy()}
							onClick={function origin() {
								setMapOpen(false)
								campAction('home')
							}}
						>
							Back to the beginning
						</button>
						<button type="button" onClick={share}>
							Share this journey
						</button>
						<button
							type="button"
							disabled={busy()}
							onClick={function fresh() {
								setMapOpen(false)
								newJourney()
							}}
						>
							<Icon name="shuffle" size={18} /> New journey
						</button>
					</div>
				</GameDialog>
			</Show>
			<Show when={helpOpen()}>
				<GameDialog
					title="Follow your curiosity."
					onClose={function closeHelp() {
						setHelpOpen(false)
					}}
				>
					<p class={styles['dialog-copy']}>Wander between regions, meet unusual people, and see what happens when you stop to look.</p>
					<dl class={styles['help-list']}>
						<div>
							<dt>WASD / Arrow keys</dt>
							<dd>Walk. Hold Shift to run.</dd>
						</div>
						<div>
							<dt>Click or tap</dt>
							<dd>Pick a place on the ground to walk to.</dd>
						</div>
						<div>
							<dt>E / Tap the prompt</dt>
							<dd>Talk to a local or investigate a curiosity.</dd>
						</div>
						<div>
							<dt>Walk through a trail exit</dt>
							<dd>Discover a new region. Return whenever you like.</dd>
						</div>
						<div>
							<dt>M / J / P</dt>
							<dd>Open the world map, journal or people.</dd>
						</div>
						<div>
							<dt>Conversations</dt>
							<dd>
								Ask anything or choose a suggestion to draft. Live AI depends on your connected runtime; local dialogue is clearly
								labelled.
							</dd>
						</div>
					</dl>
					<button
						class={styles['primary']}
						type="button"
						onClick={function wander() {
							setHelpOpen(false)
						}}
					>
						Let's wander <Icon name="compass" />
					</button>
					<div class={styles['map-actions']}>
						<button
							type="button"
							onClick={function arcade() {
								setHelpOpen(false)
								openDoom()
							}}
						>
							Open arcade
						</button>
						<button
							type="button"
							onClick={function audio() {
								setSoundOn(!soundOn())
							}}
							aria-pressed={soundOn()}
						>
							{soundOn() ? 'Mute sounds' : 'Enable sounds'}
							<Icon name={soundOn() ? 'sound' : 'mute'} size={18} />
						</button>
					</div>
				</GameDialog>
			</Show>
		</div>
	)
}
