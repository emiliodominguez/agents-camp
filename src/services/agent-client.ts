import type { Villager } from '../../shared/agents'
import { encounterId, type EncounterKey } from '../../shared/encounters'
import type { AgentHarnessId } from '../../shared/harnesses'
import type { AgentQuestion, AgentStatus, ChatLine, ClientMessage, ServerMessage, SkillSummary, UsageSnapshot } from '../../shared/protocol'

/**
 * Browser-side client for the agent backend. Opens a WebSocket (proxied through
 * Vite at `/agents`), sends the player's chat messages and spawn/remove
 * requests, and dispatches the server's events to registered listeners.
 */

type StatusListener = (agentId: string, status: AgentStatus) => void
type TokenListener = (agentId: string, text: string) => void
type ReplyListener = (agentId: string, text: string, harness?: AgentHarnessId) => void
type HelloMessage = Extract<ServerMessage, { type: 'hello' }>
type HelloListener = (message: HelloMessage) => void
type RosterListener = (villagers: Villager[]) => void
type SpawnedListener = (villager: Villager) => void
type RemovedListener = (agentId: string) => void
type HistoryListener = (agentId: string, lines: ChatLine[]) => void
type ToolListener = (agentId: string, tool: { name: string; input: unknown; summary: string; harness?: AgentHarnessId }) => void
type QuestionListener = (agentId: string, question: AgentQuestion, harness?: AgentHarnessId) => void
type SkillsListener = (skills: SkillSummary[]) => void
type UsageListener = (usage: UsageSnapshot) => void
export type AgentConnectionState = 'connecting' | 'connected' | 'disconnected'
type ConnectionListener = (state: AgentConnectionState) => void
type ErrorListener = (agentId: string, message: string, harness?: AgentHarnessId) => void

const statusListeners = new Set<StatusListener>()
const tokenListeners = new Set<TokenListener>()
const replyListeners = new Set<ReplyListener>()
const helloListeners = new Set<HelloListener>()
const rosterListeners = new Set<RosterListener>()
const spawnedListeners = new Set<SpawnedListener>()
const removedListeners = new Set<RemovedListener>()
const historyListeners = new Set<HistoryListener>()
const toolListeners = new Set<ToolListener>()
const questionListeners = new Set<QuestionListener>()
const skillsListeners = new Set<SkillsListener>()
const usageListeners = new Set<UsageListener>()
const connectionListeners = new Set<ConnectionListener>()
const errorListeners = new Set<ErrorListener>()

let socket: WebSocket | undefined
let reconnectTimer: ReturnType<typeof setTimeout> | undefined
const encounteredKeys = new Map<string, EncounterKey>()
const registeredOnConnection = new Set<string>()
let pendingHistory: string | undefined

function notifyConnection(state: AgentConnectionState): void {
	for (const listener of connectionListeners) {
		listener(state)
	}
}

function socketUrl(): string {
	const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'

	return `${protocol}://${window.location.host}/agents`
}

function connect(): void {
	notifyConnection('connecting')

	const ws = new WebSocket(socketUrl())
	socket = ws

	ws.addEventListener('open', () => {
		notifyConnection('connected')
		if (pendingHistory !== undefined) requestHistory(pendingHistory)
	})

	ws.addEventListener('message', (event) => {
		let message: ServerMessage

		try {
			message = JSON.parse(event.data as string) as ServerMessage
		} catch {
			return
		}

		if (message.type === 'hello') {
			for (const listener of helloListeners) {
				listener(message)
			}
		} else if (message.type === 'roster') {
			for (const listener of rosterListeners) {
				listener(message.villagers)
			}
		} else if (message.type === 'spawned') {
			for (const listener of spawnedListeners) {
				listener(message.villager)
			}
		} else if (message.type === 'removed') {
			for (const listener of removedListeners) {
				listener(message.agentId)
			}
		} else if (message.type === 'status') {
			for (const listener of statusListeners) {
				listener(message.agentId, message.status)
			}
		} else if (message.type === 'token') {
			for (const listener of tokenListeners) {
				listener(message.agentId, message.text)
			}
		} else if (message.type === 'reply') {
			for (const listener of replyListeners) {
				listener(message.agentId, message.text, message.harness)
			}
		} else if (message.type === 'history') {
			for (const listener of historyListeners) {
				listener(message.agentId, message.lines)
			}
		} else if (message.type === 'tool') {
			for (const listener of toolListeners) {
				listener(message.agentId, { name: message.name, input: message.input, summary: message.summary, harness: message.harness })
			}
		} else if (message.type === 'question') {
			for (const listener of questionListeners) {
				listener(message.agentId, message.question, message.harness)
			}
		} else if (message.type === 'skills') {
			for (const listener of skillsListeners) {
				listener(message.skills)
			}
		} else if (message.type === 'usage') {
			for (const listener of usageListeners) {
				listener(message.usage)
			}
		} else if (message.type === 'error') {
			for (const listener of errorListeners) {
				listener(message.agentId, message.message, message.harness)
			}
		}
	})

	ws.addEventListener('close', () => {
		socket = undefined
		registeredOnConnection.clear()
		notifyConnection('disconnected')

		if (reconnectTimer === undefined) {
			reconnectTimer = setTimeout(() => {
				reconnectTimer = undefined
				connect()
			}, 1500)
		}
	})

	ws.addEventListener('error', () => {
		ws.close()
	})
}

/** Send a typed client message if the socket is open. */
function sendMessage(message: ClientMessage): boolean {
	if (socket === undefined || socket.readyState !== WebSocket.OPEN) {
		return false
	}

	socket.send(JSON.stringify(message))

	return true
}

/** Open the connection (idempotent). Call once at startup. */
export function startAgentClient(): void {
	if (socket === undefined) {
		connect()
	}
}

/**
 * Send a chat message to a villager.
 *
 * @param agentId - The villager being addressed.
 * @param text - The player's message.
 */
export function sendChat(agentId: string, text: string): boolean {
	const key = encounteredKeys.get(agentId)
	if (key !== undefined && !registeredOnConnection.has(agentId)) requestEncounter(key)
	return sendMessage({ type: 'chat', agentId, text })
}

/** Lazily register a generated local without requesting a provider turn.
 * @param key - Deterministic identity; no prompt or agent fields cross the wire.
 * @returns Whether registration was delivered on the current connection.
 */
export function requestEncounter(key: EncounterKey): boolean {
	const id = encounterId(key)
	encounteredKeys.set(id, key)
	const sent = sendMessage({ type: 'encounter', key })
	if (sent) registeredOnConnection.add(id)
	return sent
}

/**
 * Ask the server for the saved transcript of a villager.
 *
 * @param agentId - The villager.
 */
export function requestHistory(agentId: string): void {
	const key = encounteredKeys.get(agentId)
	if (key !== undefined && !registeredOnConnection.has(agentId)) requestEncounter(key)
	pendingHistory = sendMessage({ type: 'history', agentId }) ? undefined : agentId
}

/**
 * Ask the server to spawn a new villager.
 *
 * @param options - Spawn options.
 */
export function sendSpawn(options: {
	name: string
	persona: string
	sprite: string
	tile: { column: number; row: number }
	dotColor?: string
	toolScope?: 'conversational' | 'read-only' | 'full'
	harness?: import('../../shared/harnesses').AgentHarnessId
}): void {
	sendMessage({ type: 'spawn', ...options })
}

/**
 * Ask the server to remove a villager.
 *
 * @param agentId - The villager to remove.
 */
export function sendRemove(agentId: string): void {
	sendMessage({ type: 'remove', agentId })
}

/** Ask the server to add the starter villagers (idempotent). */
export function sendSeed(): void {
	sendMessage({ type: 'seed' })
}

/**
 * Update a villager's name and/or persona on the server.
 *
 * @param agentId - The villager to update.
 * @param fields - The fields to set; only provided fields are changed.
 */
export function sendUpdate(
	agentId: string,
	fields: { name?: string; persona?: string; harness?: import('../../shared/harnesses').AgentHarnessId }
): void {
	sendMessage({ type: 'update', agentId, ...fields })
}

/**
 * Answer an AskUserQuestion the agent posed.
 *
 * @param agentId - The villager that asked.
 * @param toolUseId - The question's id.
 * @param answers - The chosen option labels.
 */
export function sendAnswer(agentId: string, toolUseId: string, answers: string[]): void {
	sendMessage({ type: 'answer', agentId, toolUseId, answers })
}

export function onAgentStatus(listener: StatusListener): () => void {
	statusListeners.add(listener)

	return () => statusListeners.delete(listener)
}

export function onAgentToken(listener: TokenListener): () => void {
	tokenListeners.add(listener)

	return () => tokenListeners.delete(listener)
}

export function onAgentReply(listener: ReplyListener): () => void {
	replyListeners.add(listener)

	return () => replyListeners.delete(listener)
}

export function onAgentHello(listener: HelloListener): () => void {
	helloListeners.add(listener)

	return () => helloListeners.delete(listener)
}

export function onRoster(listener: RosterListener): () => void {
	rosterListeners.add(listener)

	return () => rosterListeners.delete(listener)
}

export function onSpawned(listener: SpawnedListener): () => void {
	spawnedListeners.add(listener)

	return () => spawnedListeners.delete(listener)
}

export function onRemoved(listener: RemovedListener): () => void {
	removedListeners.add(listener)

	return () => removedListeners.delete(listener)
}

export function onHistory(listener: HistoryListener): () => void {
	historyListeners.add(listener)

	return () => historyListeners.delete(listener)
}

export function onAgentTool(listener: ToolListener): () => void {
	toolListeners.add(listener)

	return () => toolListeners.delete(listener)
}

export function onAgentQuestion(listener: QuestionListener): () => void {
	questionListeners.add(listener)

	return () => questionListeners.delete(listener)
}

export function onSkills(listener: SkillsListener): () => void {
	skillsListeners.add(listener)

	return () => skillsListeners.delete(listener)
}

export function onUsage(listener: UsageListener): () => void {
	usageListeners.add(listener)

	return () => usageListeners.delete(listener)
}

export function onConnectionChange(listener: ConnectionListener): () => void {
	connectionListeners.add(listener)

	return () => connectionListeners.delete(listener)
}

export function onAgentError(listener: ErrorListener): () => void {
	errorListeners.add(listener)

	return () => errorListeners.delete(listener)
}
