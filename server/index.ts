import { createServer, type IncomingMessage } from 'node:http'

import { WebSocketServer, type WebSocket } from 'ws'

import { dotColorPalette, type Villager } from '../shared/agents'
import { generateResidents, generateWanderer, isEncounterKey } from '../shared/encounters'
import { harnessDefinitions, normalizeHarness } from '../shared/harnesses'
import type { ClientMessage, ServerMessage, UsageSnapshot, VillagerUsage } from '../shared/protocol'
import { createSession, defaultAgentHarness, harnessStatuses as runtimeStatuses, type AgentSession } from './harnesses'
import { buildSessionHandoff } from './harnesses/handoff'
import { createMockSession } from './harnesses/mock-session'
import { isOriginAllowed, listenHost, parseAllowedOrigins } from './network'
import { listSkills } from './skills'
import {
	appendTranscriptLine,
	deleteTranscript,
	deleteWorkspace,
	describeStorage,
	ensureWorkspace,
	loadRoster,
	loadTranscript,
	loadUsage,
	saveRoster,
	saveUsage
} from './storage'

// Load a local .env (for harness credentials/config) if present; harmless if absent.
try {
	process.loadEnvFile()
} catch {
	// No .env file — harness adapters fall back to local credentials or mock mode.
}

const port = Number(process.env.AGENT_PORT ?? 8787)
const mockOnly = process.env.AGENT_MOCK === '1'
const allowedOrigins = parseAllowedOrigins(process.env.AGENT_ALLOWED_ORIGINS)

/** Report an explicit local-dialogue preview honestly without touching a provider.
 * @returns Runtime availability for the selected server mode.
 */
function harnessStatuses() {
	if (!mockOnly) return runtimeStatuses()
	return harnessDefinitions.map(function status(runtime) {
		return {
			id: runtime.id,
			label: runtime.label,
			live: false,
			state: 'unavailable' as const,
			detail: 'Local dialogue; live AI disabled by AGENT_MOCK=1',
			help: []
		}
	})
}

/** Check whether a live provider can be used by this server.
 * @returns Whether any runtime is live.
 */
function isLive(): boolean {
	return harnessStatuses().some(function live(runtime) {
		return runtime.live
	})
}

/** Choose the normal runtime or an explicitly isolated local-dialogue session.
 * @param villager - Character whose conversation begins on a sent message.
 * @param handlers - Transcript and streaming callbacks.
 * @param cwd - Existing provider workspace.
 * @param handoff - Saved conversation context.
 * @returns A session without sending a turn until its send method is called.
 */
function conversationSession(
	villager: Villager,
	handlers: Parameters<typeof createSession>[1],
	cwd: string,
	handoff: Parameters<typeof createSession>[3]
): AgentSession {
	return mockOnly ? createMockSession(villager, handlers, handoff) : createSession(villager, handlers, cwd, handoff)
}

const httpServer = createServer((request, response) => {
	if (request.url === '/health') {
		response.writeHead(200, { 'content-type': 'application/json' })
		response.end(JSON.stringify({ ok: true, live: isLive(), harnesses: harnessStatuses(), villagers: roster.length }))

		return
	}

	response.writeHead(426)
	response.end('Upgrade required')
})

const webSocketServer = new WebSocketServer({
	server: httpServer,
	path: '/agents',
	maxPayload: 65536,
	verifyClient: function verifyOrigin({ req }: { req: IncomingMessage }) {
		return isOriginAllowed(req.headers.origin, allowedOrigins)
	}
})

/** The current roster, loaded once on boot; saves on every mutation. */
let roster: Villager[] = loadRoster().map((villager) => ({
	...villager,
	harness: normalizeHarness(villager.harness ?? defaultAgentHarness())
}))

/** All-time per-villager usage, keyed by agentId. Persisted on every update. */
const usage = loadUsage()

/** Build the wire snapshot from the in-memory usage map. */
function usageSnapshot(): UsageSnapshot {
	const villagers: VillagerUsage[] = [...usage.values()].map((entry) => {
		const villager = roster.find((candidate) => candidate.id === entry.agentId)

		return {
			...entry,
			harness: normalizeHarness(villager?.harness ?? entry.harness ?? defaultAgentHarness())
		}
	})
	const totals = villagers.reduce(
		(accumulator, entry) => ({
			turns: accumulator.turns + entry.turns,
			inputTokens: accumulator.inputTokens + entry.inputTokens,
			outputTokens: accumulator.outputTokens + entry.outputTokens,
			cacheCreateTokens: accumulator.cacheCreateTokens + entry.cacheCreateTokens,
			cacheReadTokens: accumulator.cacheReadTokens + entry.cacheReadTokens
		}),
		{ turns: 0, inputTokens: 0, outputTokens: 0, cacheCreateTokens: 0, cacheReadTokens: 0 }
	)

	return { villagers, totals, at: Date.now() }
}

/** Every connected socket, so roster broadcasts reach all open tabs. */
const sockets = new Set<WebSocket>()

/** Per-socket session maps, used to invalidate a villager session across tabs. */
const sessionMaps = new Set<Map<string, AgentSession>>()

/**
 * Send a typed server message over a socket if it is still open.
 *
 * @param socket - The client socket.
 * @param message - The message to send.
 */
function send(socket: WebSocket, message: ServerMessage): void {
	if (socket.readyState === socket.OPEN) {
		socket.send(JSON.stringify(message))
	}
}

/** Broadcast a typed message to every connected client. */
function broadcast(message: ServerMessage): void {
	for (const socket of sockets) {
		send(socket, message)
	}
}

/** Close cached sessions for one villager across every connected socket. */
function closeAgentSessions(agentId: string): void {
	for (const map of sessionMaps) {
		map.get(agentId)?.close()
		map.delete(agentId)
	}
}

/**
 * Slugify a free-form name into an id (`Test Villager` → `test-villager`),
 * appending `-N` until it is unique within the roster.
 *
 * @param name - The villager's display name.
 * @returns A unique id.
 */
function makeId(name: string): string {
	const slug = name
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/(^-|-$)/g, '')
		.slice(0, 80)

	if (slug === '') {
		return `villager-${Date.now()}`
	}
	// Generated identities own this namespace, even before first conversation.
	const base = slug.startsWith('local-') ? `companion-${slug}` : slug

	let candidate = base
	let suffix = 2

	while (roster.some((villager) => villager.id === candidate)) {
		candidate = `${base}-${suffix}`
		suffix += 1
	}

	return candidate
}

/** Pick a pleasant default dot colour from the shared palette. */
function pickDotColor(): string {
	return dotColorPalette[roster.length % dotColorPalette.length] ?? '#7c9cff'
}

webSocketServer.on('connection', (socket) => {
	sockets.add(socket)

	// Receiver errors, including maxPayload violations, belong to this client.
	// An unhandled EventEmitter error would otherwise terminate the backend.
	socket.on('error', function rejectSocket() {
		socket.terminate()
	})

	// Each connection owns its own per-villager sessions so tabs don't share
	// streaming state. The roster itself is shared (server-owned).
	const sessions = new Map<string, AgentSession>()
	sessionMaps.add(sessions)

	/**
	 * Lazily create (and cache) the session for a villager, wiring its callbacks
	 * to this socket and persisting every committed line.
	 *
	 * @param agentId - The villager to get a session for.
	 * @returns The session, or undefined if the agent id is unknown.
	 */
	function sessionFor(agentId: string): AgentSession | undefined {
		const existing = sessions.get(agentId)

		if (existing !== undefined) {
			return existing
		}

		const villager = roster.find((v) => v.id === agentId)

		if (villager === undefined) {
			return undefined
		}

		const workspace = ensureWorkspace(agentId)
		const harness = normalizeHarness(villager.harness ?? defaultAgentHarness())
		const handoff = buildSessionHandoff(villager, loadTranscript(agentId))

		const session = conversationSession(
			villager,
			{
				onStatus: (status) => send(socket, { type: 'status', agentId, status }),
				onToken: (text) => send(socket, { type: 'token', agentId, text }),
				onReply: (text) => {
					appendTranscriptLine(agentId, { kind: 'message', from: 'agent', text, at: Date.now(), harness })
					send(socket, { type: 'reply', agentId, text, harness })
				},
				onTool: (event) => {
					appendTranscriptLine(agentId, {
						kind: 'tool',
						name: event.name,
						input: event.input,
						summary: event.summary,
						at: Date.now(),
						harness
					})
					send(socket, { type: 'tool', agentId, name: event.name, input: event.input, summary: event.summary, harness })
				},
				onQuestion: (event) => {
					appendTranscriptLine(agentId, {
						kind: 'question',
						from: 'agent',
						at: Date.now(),
						question: { ...event },
						harness
					})
					send(socket, { type: 'question', agentId, question: { ...event }, harness })
				},
				onResult: (event) => {
					const current = usage.get(agentId) ?? {
						agentId,
						name: villager.name,
						harness,
						turns: 0,
						inputTokens: 0,
						outputTokens: 0,
						cacheCreateTokens: 0,
						cacheReadTokens: 0
					}

					const updated: VillagerUsage = {
						...current,
						name: villager.name,
						harness,
						turns: current.turns + event.turns,
						inputTokens: current.inputTokens + event.inputTokens,
						outputTokens: current.outputTokens + event.outputTokens,
						cacheCreateTokens: current.cacheCreateTokens + event.cacheCreateTokens,
						cacheReadTokens: current.cacheReadTokens + event.cacheReadTokens,
						lastActiveAt: Date.now()
					}

					usage.set(agentId, updated)
					saveUsage(usage)
					broadcast({ type: 'usage', usage: usageSnapshot() })
				},
				onError: (message) => {
					appendTranscriptLine(agentId, { kind: 'error', message, at: Date.now(), harness })
					send(socket, { type: 'error', agentId, message, harness })
				}
			},
			workspace,
			handoff
		)

		sessions.set(agentId, session)

		return session
	}

	send(socket, {
		type: 'hello',
		live: isLive(),
		harnesses: harnessStatuses(),
		defaultHarness: defaultAgentHarness()
	})
	send(socket, { type: 'roster', villagers: roster })
	send(socket, { type: 'usage', usage: usageSnapshot() })

	void (async () => {
		const skills = await listSkills()
		send(socket, { type: 'skills', skills })
	})()

	socket.on('message', (raw) => {
		let parsed: ClientMessage

		try {
			parsed = JSON.parse(raw.toString()) as ClientMessage
		} catch {
			return
		}

		if (typeof parsed !== 'object' || parsed === null || typeof parsed.type !== 'string') return
		if ('agentId' in parsed && (typeof parsed.agentId !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(parsed.agentId))) {
			send(socket, { type: 'error', agentId: '', message: 'Invalid villager identifier' })
			return
		}

		if (parsed.type === 'encounter') {
			if (
				!isEncounterKey(parsed.key) ||
				Object.keys(parsed).some(function unexpected(key) {
					return key !== 'type' && key !== 'key'
				})
			) {
				send(socket, { type: 'error', agentId: '', message: 'Invalid encounter address' })
				return
			}
			const locals = generateResidents(parsed.key.seed, parsed.key.regionX, parsed.key.regionY)
			if (parsed.key.slot >= locals.length) {
				send(socket, { type: 'error', agentId: '', message: 'No resident at that encounter address' })
				return
			}
			const generated = generateWanderer(parsed.key)
			const existing = roster.find(function matches(villager) {
				return villager.id === generated.id
			})
			if (existing !== undefined) {
				// Keep user edits and transcript identity; opening a chat is idempotent.
				send(socket, { type: 'roster', villagers: roster })
				return
			}
			const preferred = defaultAgentHarness()
			const available = harnessStatuses().filter(function live(runtime) {
				return runtime.live
			})
			const harness = available.some(function isDefault(runtime) {
				return runtime.id === preferred
			})
				? preferred
				: (available[0]?.id ?? preferred)
			const villager = { ...generated, harness }
			roster = [...roster, villager]
			saveRoster(roster)
			broadcast({ type: 'spawned', villager })
			return
		}

		if (parsed.type === 'chat') {
			if (typeof parsed.text !== 'string' || parsed.text.trim() === '') {
				return
			}

			const session = sessionFor(parsed.agentId)

			if (session === undefined) {
				send(socket, { type: 'error', agentId: parsed.agentId, message: 'Unknown villager' })

				return
			}

			// Persist the player line before kicking off the reply, so transcripts
			// are always faithful even if the reply errors.
			appendTranscriptLine(parsed.agentId, {
				kind: 'message',
				from: 'you',
				text: parsed.text,
				at: Date.now()
			})
			session.send(parsed.text)
		} else if (parsed.type === 'history') {
			if (
				!roster.some(function known(villager) {
					return villager.id === parsed.agentId
				})
			) {
				send(socket, { type: 'error', agentId: typeof parsed.agentId === 'string' ? parsed.agentId : '', message: 'Unknown villager' })
				return
			}
			send(socket, { type: 'history', agentId: parsed.agentId, lines: loadTranscript(parsed.agentId) })
		} else if (parsed.type === 'spawn') {
			if (
				typeof parsed.name !== 'string' ||
				typeof parsed.persona !== 'string' ||
				typeof parsed.sprite !== 'string' ||
				typeof parsed.tile !== 'object' ||
				parsed.tile === null ||
				!Number.isSafeInteger(parsed.tile.column) ||
				!Number.isSafeInteger(parsed.tile.row)
			) {
				send(socket, { type: 'error', agentId: '', message: 'Invalid companion details' })
				return
			}
			const name = (parsed.name ?? '').trim()
			const personaText = (parsed.persona ?? '').trim()

			if (name === '' || personaText === '') {
				send(socket, { type: 'error', agentId: '', message: 'Name and persona are required' })

				return
			}

			const id = makeId(name)
			const villager: Villager = {
				id,
				name,
				tile: parsed.tile,
				sprite: parsed.sprite,
				dotColor: parsed.dotColor ?? pickDotColor(),
				// New villagers get a tent so spawning is light-weight.
				structure: 'tent-1',
				harness: normalizeHarness(parsed.harness ?? defaultAgentHarness()),
				persona: `You are ${name}. ${personaText}`,
				toolScope: parsed.toolScope ?? 'full'
			}

			roster = [...roster, villager]
			saveRoster(roster)
			broadcast({ type: 'spawned', villager })
		} else if (parsed.type === 'seed') {
			// Old clients may still send this. A journey has generated locals now.
			return
		} else if (parsed.type === 'answer') {
			if (
				typeof parsed.toolUseId !== 'string' ||
				!Array.isArray(parsed.answers) ||
				!parsed.answers.every(function text(answer) {
					return typeof answer === 'string'
				})
			)
				return
			const session = sessions.get(parsed.agentId)

			if (session === undefined) {
				return
			}

			session.answer(parsed.toolUseId, parsed.answers)
		} else if (parsed.type === 'update') {
			if (
				(parsed.name !== undefined && typeof parsed.name !== 'string') ||
				(parsed.persona !== undefined && typeof parsed.persona !== 'string')
			) {
				send(socket, { type: 'error', agentId: parsed.agentId, message: 'Invalid companion details' })
				return
			}
			const target = roster.find((villager) => villager.id === parsed.agentId)

			if (target === undefined) {
				send(socket, { type: 'error', agentId: parsed.agentId, message: 'Unknown villager' })

				return
			}

			const updated: Villager = {
				...target,
				name: parsed.name?.trim() !== '' && parsed.name !== undefined ? parsed.name.trim() : target.name,
				harness: normalizeHarness(parsed.harness ?? target.harness ?? defaultAgentHarness()),
				persona: parsed.persona?.trim() !== '' && parsed.persona !== undefined ? parsed.persona.trim() : target.persona
			}

			roster = roster.map((villager) => (villager.id === parsed.agentId ? updated : villager))
			saveRoster(roster)

			// Close any existing session so the next message rebuilds with the new
			// prompt and selected harness; provider sessions are not portable.
			closeAgentSessions(parsed.agentId)

			broadcast({ type: 'roster', villagers: roster })
		} else if (parsed.type === 'remove') {
			const before = roster.length
			roster = roster.filter((villager) => villager.id !== parsed.agentId)

			if (roster.length === before) {
				return
			}

			saveRoster(roster)
			deleteTranscript(parsed.agentId)
			deleteWorkspace(parsed.agentId)
			usage.delete(parsed.agentId)
			saveUsage(usage)
			closeAgentSessions(parsed.agentId)
			broadcast({ type: 'removed', agentId: parsed.agentId })
			broadcast({ type: 'usage', usage: usageSnapshot() })
		}
	})

	socket.on('close', () => {
		sockets.delete(socket)
		sessionMaps.delete(sessions)

		for (const session of sessions.values()) {
			session.close()
		}

		sessions.clear()
	})
})

httpServer.listen(port, listenHost, () => {
	// eslint-disable-next-line no-console
	const address = httpServer.address()
	console.log(`agent backend listening on ws://localhost:${typeof address === 'object' && address !== null ? address.port : port}/agents`)
	// eslint-disable-next-line no-console
	console.log(
		`harnesses: ${harnessStatuses()
			.map((harness) => `${harness.label}: ${harness.detail}`)
			.join('; ')}`
	)
	// eslint-disable-next-line no-console
	console.log(`storage: ${describeStorage()}`)
})
