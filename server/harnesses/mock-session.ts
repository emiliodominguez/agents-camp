import type { Villager } from '../../shared/agents'
import type { AgentSession, SessionHandlers, SessionHandoff } from './session-types'

const interestReplies: Record<string, string> = {
	'impossible maps':
		'My favourite map has a blank space marked “something worth finding”. Try drawing your day as a landscape: a mountain for a challenge, a little lake for a quiet moment.',
	'very small adventures':
		'A tiny adventure only needs one unfamiliar detail. Take a different path, look closely at a leaf, or give your next picnic a completely unnecessary name.',
	constellations:
		'I like inventing constellations from ordinary things. Three crumbs and a button become the Great Biscuit Bear. What would you put in your own sky?',
	'odd inventions':
		'An invention I would love: a pocket-sized applause machine for finishing the washing-up. Start with one tiny annoyance and imagine an absurdly kind solution.',
	'forest sounds':
		'In my little woodland stories, every sound is an instrument: rain keeps time, leaves whisper, and one very enthusiastic frog takes the solo.',
	'forgotten stories':
		'A good story can begin with an object nobody remembers owning. A key, a postcard, an oddly warm pebble. Who left it, and why does it matter now?',
	'comfort food':
		'My imaginary comfort food is a warm apple bun shared beside a window. The sharing matters as much as the bun. What food feels like home to you?',
	'clever riddles': 'Try this one: what gets wetter the more it dries? A towel! I favour riddles that make you groan and smile at the same time.',
	'curious creatures':
		'I have been imagining a snail that delivers letters but only to people who need to slow down. What wonderfully impractical creature would you invent?',
	'unexpected friendships':
		'Some of the nicest friendships start with a small shared curiosity. Ask someone what they have enjoyed lately, then give their answer a little room.',
	'colour combinations':
		'I would pair a soft sky blue with warm ivory and a little apricot. One colour for calm, one for breathing room, and one small spark.',
	'making things by hand':
		'Start with something small enough to finish today: fold a paper creature, draw a tiny map, or mend one loose button. Imperfect things can have the most personality.'
}

/** Build honest, context-sensitive local dialogue when no AI runtime is available.
 * @param villager - Character and optional generated personality.
 * @param text - Actual player input.
 * @param turn - Completed local turns; varies creative responses.
 * @returns A bounded local response, never a simulated claim of live AI work.
 */
export function localDialogue(villager: Villager, text: string, turn = 0): string {
	const message = text.toLowerCase().trim()
	const identity = villager.encounter
	const name = villager.name
	const interest = identity?.interest ?? 'small adventures'
	const title = identity?.title ?? 'travelling companion'
	const introduction = turn === 0 ? 'Local dialogue · live AI is unavailable.\n\n' : ''
	let reply: string

	if (/^(hi|hello|hey|hiya|greetings|good (morning|evening|afternoon))[!?.\s]*$/.test(message)) {
		reply = identity?.greeting ?? `Hello! I'm ${name}. A little company makes any path nicer.`
	} else if (/\b(thanks|thank you|cheers)\b/.test(message)) {
		reply = `You are very welcome. ${identity?.mood === 'feeling mischievous' ? 'I shall accept payment in excellent puns.' : 'I am glad we crossed paths.'}`
	} else if (/\b(bye|goodbye|see you)\b/.test(message)) {
		reply = 'Happy wandering! If you come back this way, our conversation will still be here.'
	} else if (/\b(how are you|how.s it going|how do you feel|your mood)\b/.test(message)) {
		reply = `Feeling ${identity?.mood ?? 'quietly curious'} today. I have been thinking about ${interest}. How has your day been?`
	} else if (/\b(who are you|your name|yourself|your job|your work|life like|occupation)\b/.test(message) || message.includes(title)) {
		reply = `I'm ${name}, the ${title}. In this little world, I spend my days thinking about ${interest}. ${identity ? `I am also the sort of person who ${identity.quirk}.` : 'I always enjoy meeting a new traveller.'}`
	} else if (message.includes(interest) || /\b(your (hobby|hobbies|interest|interests|favourite|favorite))\b/.test(message)) {
		reply = interestReplies[interest] ?? `I am fond of ${interest}. What has caught your curiosity lately?`
	} else if (/\b(story|tale)\b/.test(message)) {
		const beginnings = [
			'a cloud misplaced its shadow',
			'a kettle decided to learn the violin',
			'a beetle opened a very small library',
			'a lost button applied to become the moon',
			'a frog wrote an invitation to the rain'
		]
		const endings = [
			'a picnic solved absolutely nothing, but made everyone feel better',
			'the smallest voice in the room had the best idea',
			'they discovered that a detour could be a destination',
			'a new friendship turned out to be the real invention',
			'everybody went home with a different question'
		]
		const variation = (turn + (identity?.key.slot ?? 0)) % beginnings.length
		reply = `Here is a tiny invented tale: one morning, ${beginnings[variation]}. ${name}, the ${title}, offered to help. After three wonderfully wrong guesses, ${endings[(variation + 2) % endings.length]}.`
	} else if (/\b(riddle|puzzle)\b/.test(message)) {
		const riddles = [
			'What has keys but opens no locks? A piano.',
			'What has a head and a tail but no body? A coin.',
			'What gets bigger the more you take away? A hole.'
		]
		reply = `${riddles[turn % riddles.length]} I can never resist a small sideways thought.`
	} else if (/\b(where|wander|explore|direction|adventure)\b/.test(message)) {
		reply =
			'Each edge of this region leads somewhere new. Try a path you have not taken, talk to whoever you meet, and stop at anything that catches your eye. The map can help you find your way back.'
	} else if (/\b(idea|playful|bored|inspire|creative)\b/.test(message)) {
		reply = `A little challenge from a ${title}: invent a tiny festival celebrating ${interest}. Give it a name, a snack, and one wonderfully odd rule. What would your rule be?`
	} else if (/\b(sad|lonely|rough day|bad day|upset)\b/.test(message)) {
		reply =
			'That sounds like a hard day. I can offer a little company here. Perhaps start with one gentle thing: a drink of water, a quiet breath, or a message to someone you trust.'
	} else {
		reply = `I can offer a few local stories and thoughts about ${interest}, but my live AI connection is unavailable, so I cannot properly answer that request yet. Connect a runtime in Companions for open-ended conversation. In the meantime, you can ask about my work, a tiny story, or a riddle.`
	}
	return introduction + reply
}

/** Stream lightweight local dialogue, serializing turns so replies cannot overlap.
 * @param villager - The addressed character.
 * @param handlers - Wire callbacks for status and transcript events.
 * @param handoff - Existing transcript used to continue local turn variation.
 * @returns A session that never invokes an external provider.
 */
export function createMockSession(villager: Villager, handlers: SessionHandlers, handoff: SessionHandoff): AgentSession {
	let turn = handoff.transcript.filter(function assistant(line) {
		return line.kind === 'message' && line.from === 'agent'
	}).length
	let closed = false
	let queue = Promise.resolve()
	const timers = new Map<ReturnType<typeof setTimeout>, () => void>()

	/** Wait for a streaming beat while allowing close to release all promises.
	 * @param ms - Delay in milliseconds.
	 * @returns Completion after the delay or session closure.
	 */
	function wait(ms: number): Promise<void> {
		return new Promise(function pause(resolve) {
			const timer = setTimeout(function finish() {
				timers.delete(timer)
				resolve()
			}, ms)
			timers.set(timer, resolve)
		})
	}

	/** Complete one queued local reply.
	 * @param text - Player input.
	 */
	async function respond(text: string): Promise<void> {
		if (closed) return
		const reply = localDialogue(villager, text, turn++)
		handlers.onStatus('working')
		await wait(180)
		if (closed) return
		handlers.onStatus('talking')
		const words = reply.split(' ')
		for (let index = 0; index < words.length; index += 1) {
			if (closed) return
			handlers.onToken((index === 0 ? '' : ' ') + words[index])
			await wait(12)
		}
		if (closed) return
		handlers.onReply(reply)
		handlers.onStatus('idle')
	}

	return {
		send: function send(text) {
			queue = queue.then(function next() {
				return respond(text)
			})
		},
		answer: function answer() {
			/* Local dialogue does not ask structured questions. */
		},
		close: function close() {
			closed = true
			for (const [timer, resolve] of timers) {
				clearTimeout(timer)
				resolve()
			}
			timers.clear()
		}
	}
}
