import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { generateResidents } from '../shared/encounters'
import type { ServerMessage } from '../shared/protocol'

/** Start a mock-only backend whose files and sockets are owned by this fixture.
 * @param cleanup - Test hook registering fixture disposal.
 * @returns An isolated running backend and a tracked socket opener.
 */
async function startFixture(cleanup: (callback: () => Promise<void>) => void) {
	const directory = await mkdtemp(join(tmpdir(), 'agents-camp-protocol-'))
	const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
		cwd: process.cwd(),
		env: { ...process.env, AGENT_PORT: '0', AGENT_DATA_DIR: directory, AGENT_MOCK: '1' },
		stdio: ['ignore', 'pipe', 'pipe']
	})
	const sockets: WebSocket[] = []
	cleanup(async function dispose() {
		for (const socket of sockets) socket.terminate()
		if (child.exitCode === null) {
			child.kill('SIGTERM')
			await once(child, 'exit')
		}
		await rm(directory, { recursive: true, force: true })
	})
	const address = await serverAddress(child)
	/** Connect a tracked browser-equivalent client.
	 * @returns An open socket and its ordered message reader.
	 */
	async function connect() {
		const socket = new WebSocket(address)
		sockets.push(socket)
		const wire = messagesFor(socket)
		await once(socket, 'open')
		return { socket, wire }
	}
	return { directory, child, address, connect }
}

/** Wait for the isolated server to report its OS-assigned port.
 * @param child - Owned fixture process.
 * @returns The fixture's local WebSocket URL.
 */
function serverAddress(child: ChildProcess): Promise<string> {
	return new Promise(function ready(resolve, reject) {
		let output = ''
		const timeout = setTimeout(function expired() {
			reject(new Error(`Fixture did not start: ${output}`))
		}, 8000)
		child.stdout!.on('data', function received(chunk) {
			output += chunk.toString()
			const match = output.match(/listening on (ws:\/\/localhost:\d+\/agents)/)
			if (match) {
				clearTimeout(timeout)
				resolve(match[1]!)
			}
		})
		child.stderr!.on('data', function errorOutput(chunk) {
			output += chunk.toString()
		})
		child.once('error', function failed(error) {
			clearTimeout(timeout)
			reject(error)
		})
		child.once('exit', function exited(code) {
			clearTimeout(timeout)
			reject(new Error(`Fixture exited (${code}): ${output}`))
		})
	})
}

/** Receive ordered wire messages without dropping broadcasts between assertions.
 * @param socket - Fixture WebSocket.
 * @returns A predicate-based message reader and captured events.
 */
function messagesFor(socket: WebSocket) {
	const messages: ServerMessage[] = []
	socket.on('message', function capture(raw) {
		messages.push(JSON.parse(raw.toString()) as ServerMessage)
	})
	/** Wait for and consume a matching wire message.
	 * @param predicate - Expected event shape.
	 * @returns The matched event.
	 */
	async function take(predicate: (message: ServerMessage) => boolean): Promise<ServerMessage> {
		const deadline = Date.now() + 7000
		while (Date.now() < deadline) {
			const index = messages.findIndex(predicate)
			if (index >= 0) return messages.splice(index, 1)[0]!
			await delay(10)
		}
		throw new Error(`Wire message missing; saw ${JSON.stringify(messages)}`)
	}
	return { messages, take }
}

test(
	'encounter registration is validated, lazy, idempotent and preserves transcript and saved edits',
	{ timeout: 20000 },
	async function encounterWire(t) {
		const directory = await mkdtemp(join(tmpdir(), 'agents-camp-encounters-'))
		const keeper = {
			id: 'keeper',
			name: 'Saved friend',
			tile: { column: 5, row: 6 },
			sprite: 'citizen-1',
			dotColor: '#47788b',
			structure: 'tent-1',
			persona: 'I am an existing saved friend.'
		}
		await writeFile(join(directory, 'villagers.json'), JSON.stringify([keeper]))
		const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
			cwd: process.cwd(),
			env: { ...process.env, AGENT_PORT: '0', AGENT_DATA_DIR: directory, AGENT_MOCK: '1' },
			stdio: ['ignore', 'pipe', 'pipe']
		})
		let socket: WebSocket | undefined
		t.after(async function cleanup() {
			socket?.terminate()
			if (child.exitCode === null) {
				child.kill('SIGTERM')
				await once(child, 'exit')
			}
			await rm(directory, { recursive: true, force: true })
		})
		const address = await serverAddress(child)
		socket = new WebSocket(address)
		const wire = messagesFor(socket)
		await once(socket, 'open')
		const hello = await wire.take(function handshake(message) {
			return message.type === 'hello'
		})
		assert.ok(
			hello.type === 'hello' &&
				!hello.live &&
				hello.harnesses.every(function unavailable(runtime) {
					return !runtime.live
				})
		)
		const initial = await wire.take(function roster(message) {
			return message.type === 'roster'
		})
		assert.ok(initial.type === 'roster' && initial.villagers.length === 1 && initial.villagers[0]!.id === keeper.id)
		assert.deepEqual(await readdir(join(directory, 'chats')), [])
		assert.deepEqual(await readdir(join(directory, 'workspace')), [])
		for (const invalid of [
			null,
			[],
			{ type: 'encounter', key: { seed: '../oops', regionX: 0, regionY: 0, slot: 0 } },
			{ type: 'encounter', key: { seed: 7, regionX: 0, regionY: 0, slot: 0 }, persona: 'overwrite' },
			{ type: 'encounter', key: { seed: 7, regionX: 0, regionY: 0, slot: 5 } },
			{ type: 'history', agentId: '../villagers' },
			{ type: 'spawn', name: 4 },
			{ type: 'update', agentId: 'keeper', name: 4 },
			{ type: 'answer', agentId: 'keeper', answers: null }
		])
			socket.send(JSON.stringify(invalid))
		const person = generateResidents(7, 0, 0)[0]!
		socket.send(JSON.stringify({ type: 'encounter', key: person.encounter!.key }))
		const spawned = await wire.take(function joined(message) {
			return message.type === 'spawned'
		})
		assert.ok(spawned.type === 'spawned')
		assert.equal(spawned.villager.id, person.id)
		assert.equal(spawned.villager.persona, person.persona)
		assert.equal(spawned.villager.toolScope, 'conversational')
		socket.send(JSON.stringify({ type: 'history', agentId: person.id }))
		const history = await wire.take(function saved(message) {
			return message.type === 'history'
		})
		assert.ok(history.type === 'history' && history.lines.length === 0)
		assert.deepEqual(await readdir(join(directory, 'chats')), [])
		assert.deepEqual(await readdir(join(directory, 'workspace')), [], 'Opening conversation must not create a provider session')
		assert.equal(
			wire.messages.some(function token(message) {
				return ['token', 'reply', 'status'].includes(message.type)
			}),
			false
		)
		socket.send(JSON.stringify({ type: 'update', agentId: person.id, name: 'My renamed friend', persona: 'A user-edited conversation persona.' }))
		await wire.take(function updated(message) {
			return (
				message.type === 'roster' &&
				message.villagers.some(function renamed(villager) {
					return villager.name === 'My renamed friend'
				})
			)
		})
		socket.send(JSON.stringify({ type: 'encounter', key: person.encounter!.key }))
		const revisit = await wire.take(function roster(message) {
			return message.type === 'roster'
		})
		assert.ok(revisit.type === 'roster')
		assert.equal(revisit.villagers.length, 2)
		assert.equal(
			revisit.villagers.find(function resident(villager) {
				return villager.id === person.id
			})!.name,
			'My renamed friend'
		)
		socket.send(JSON.stringify({ type: 'chat', agentId: person.id, text: 'Tell me a tiny story.' }))
		const reply = await wire.take(function answered(message) {
			return message.type === 'reply'
		})
		assert.ok(reply.type === 'reply' && reply.text.includes('live AI is unavailable') && reply.text.includes('invented tale'))
		socket.close()
		await once(socket, 'close')
		socket = new WebSocket(address)
		const returning = messagesFor(socket)
		await once(socket, 'open')
		socket.send(JSON.stringify({ type: 'encounter', key: person.encounter!.key }))
		socket.send(JSON.stringify({ type: 'history', agentId: person.id }))
		const restored = await returning.take(function saved(message) {
			return message.type === 'history'
		})
		assert.ok(restored.type === 'history')
		assert.equal(restored.lines.length, 2)
		assert.ok(restored.lines[0]!.kind === 'message' && restored.lines[0].text === 'Tell me a tiny story.')
		const persisted = JSON.parse(await readFile(join(directory, 'villagers.json'), 'utf8'))
		assert.equal(persisted.length, 2)
		assert.equal(persisted[0].persona, keeper.persona)
	}
)

test(
	'an oversized encounter frame closes only its socket and the backend accepts new connections',
	{ timeout: 15000 },
	async function oversizedFrame(t) {
		const fixture = await startFixture(t.after.bind(t))
		const survivor = await fixture.connect()
		await survivor.wire.take(function hello(message) {
			return message.type === 'hello'
		})
		const oversized = await fixture.connect()
		const closed = once(oversized.socket, 'close')
		oversized.socket.send(JSON.stringify({ type: 'encounter', key: { seed: 7, regionX: 0, regionY: 0, slot: 0 }, padding: 'x'.repeat(65536) }))
		await closed
		assert.equal(fixture.child.exitCode, null)
		const healthUrl = fixture.address.replace('ws:', 'http:').replace('/agents', '/health')
		const health = await fetch(healthUrl)
		assert.equal(health.status, 200)
		const fresh = await fixture.connect()
		await fresh.wire.take(function hello(message) {
			return message.type === 'hello'
		})
		const person = generateResidents(7, 0, 0)[0]!
		fresh.socket.send(JSON.stringify({ type: 'encounter', key: person.encounter!.key }))
		const joined = await survivor.wire.take(function resident(message) {
			return message.type === 'spawned'
		})
		assert.ok(joined.type === 'spawned' && joined.villager.id === person.id)
	}
)

test('path-safe legacy IDs longer than 120 characters retain history and management access', { timeout: 15000 }, async function legacyId(t) {
	const directory = await mkdtemp(join(tmpdir(), 'agents-camp-legacy-id-'))
	const id = 'a'.repeat(121)
	const villager = {
		id,
		name: 'Long-standing friend',
		tile: { column: 5, row: 6 },
		sprite: 'citizen-1',
		dotColor: '#47788b',
		structure: 'tent-1',
		persona: 'An existing saved companion.'
	}
	const lines = [{ kind: 'message', from: 'you', text: 'Our previous conversation.', at: 123 }]
	await mkdir(join(directory, 'chats'))
	await writeFile(join(directory, 'villagers.json'), JSON.stringify([villager]))
	await writeFile(join(directory, 'chats', `${id}.json`), JSON.stringify(lines))
	const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
		cwd: process.cwd(),
		env: { ...process.env, AGENT_PORT: '0', AGENT_DATA_DIR: directory, AGENT_MOCK: '1' },
		stdio: ['ignore', 'pipe', 'pipe']
	})
	let socket: WebSocket | undefined
	t.after(async function cleanup() {
		socket?.terminate()
		if (child.exitCode === null) {
			child.kill('SIGTERM')
			await once(child, 'exit')
		}
		await rm(directory, { recursive: true, force: true })
	})
	socket = new WebSocket(await serverAddress(child))
	const wire = messagesFor(socket)
	await once(socket, 'open')
	socket.send(JSON.stringify({ type: 'history', agentId: id }))
	const history = await wire.take(function outcome(message) {
		return message.type === 'history' || message.type === 'error'
	})
	assert.ok(history.type === 'history', `Legacy history was rejected: ${JSON.stringify(history)}`)
	assert.deepEqual(history.lines, lines)
	socket.send(JSON.stringify({ type: 'update', agentId: id, name: 'Renamed saved friend' }))
	const updated = await wire.take(function renamed(message) {
		return message.type === 'roster' && message.villagers[0]?.name === 'Renamed saved friend'
	})
	assert.ok(updated.type === 'roster' && updated.villagers[0]?.id === id)
	assert.deepEqual(JSON.parse(await readFile(join(directory, 'chats', `${id}.json`), 'utf8')), lines)
	for (const unsafe of ['../villagers', '..', '/tmp/other', 'nested/agent', 'nested\\agent']) {
		socket.send(JSON.stringify({ type: 'history', agentId: unsafe }))
		const rejected = await wire.take(function error(message) {
			return message.type === 'error'
		})
		assert.ok(rejected.type === 'error' && rejected.message === 'Invalid villager identifier')
	}
	socket.send(JSON.stringify({ type: 'history', agentId: 'unknown-safe-id' }))
	const unknown = await wire.take(function error(message) {
		return message.type === 'error'
	})
	assert.ok(unknown.type === 'error' && unknown.message === 'Unknown villager')
})

test('the backend refuses other websites and stays off the network', async function network(t) {
	const { address } = await startFixture(t.after.bind(t))
	const refused = new WebSocket(address, { origin: 'https://example.com' })
	const [failure] = await once(refused, 'error')
	assert.match(String(failure), /401/)

	const page = new WebSocket(address, { origin: 'http://localhost:5180' })
	await once(page, 'open')
	page.terminate()

	const external = Object.values(networkInterfaces())
		.flat()
		.find(function reachable(entry) {
			return entry?.family === 'IPv4' && !entry.internal
		})
	if (external === undefined) return
	const outside = new WebSocket(address.replace('localhost', external.address))
	const [unreachable] = await once(outside, 'error')
	assert.match(String(unreachable), /ECONNREFUSED/)
})
