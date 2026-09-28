import { render } from 'solid-js/web'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/outfit'

import './styles.css'
import { helpOpen, mapOpen, setHelpOpen, setMapOpen } from './state/expedition'

import {
	onAgentHello,
	onAgentError,
	onAgentQuestion,
	onAgentReply,
	onAgentStatus,
	onAgentTool,
	onAgentToken,
	onConnectionChange,
	onHistory,
	onRemoved,
	onRoster,
	onSkills,
	onSpawned,
	onUsage,
	startAgentClient
} from './services/agent-client'
import {
	appendAgentQuestion,
	appendAgentToken,
	appendAgentTool,
	chatAgent,
	closeChat,
	commitAgentReply,
	recordAgentError,
	recordAgentStatus,
	setAgentConnectionState,
	setBackendStatus,
	setChatHistory,
	setSpawnOpen,
	spawnOpen
} from './overlay/state'
import { addVillager, removeVillager, setRoster } from './state/roster'
import { setSkills, setSkillsOpen, skillsOpen } from './state/skills'
import { setUsage, setUsageOpen, usageOpen } from './state/usage'
import { Overlay } from './overlay/overlay'

const overlayRoot = document.getElementById('overlay')

if (overlayRoot !== null) {
	render(Overlay, overlayRoot)
}

// Connect to the agent backend and route its stream into the overlay state.
onAgentHello((hello) => setBackendStatus(hello))
onConnectionChange((state) => setAgentConnectionState(state))
onAgentStatus((agentId, status) => recordAgentStatus(agentId, status))
onAgentToken((agentId, text) => appendAgentToken(agentId, text))
onAgentReply((agentId, text, harness) => commitAgentReply(agentId, text, harness))
onAgentTool((agentId, tool) => appendAgentTool(agentId, tool))
onAgentQuestion((agentId, question, harness) => appendAgentQuestion(agentId, question, harness))
onAgentError((agentId, message, harness) => recordAgentError(agentId, message, harness))
onRoster((villagers) => setRoster(villagers))
onSpawned((villager) => addVillager(villager))
onRemoved((agentId) => removeVillager(agentId))
onHistory((agentId, lines) => setChatHistory(agentId, lines))
onSkills((list) => setSkills(list))
onUsage((snapshot) => setUsage(snapshot))
startAgentClient()

// Escape closes whichever overlay panel is open.
window.addEventListener('keydown', (event) => {
	if (event.key === 'Escape') {
		if (helpOpen() || mapOpen()) {
			event.preventDefault()
			setHelpOpen(false)
			setMapOpen(false)
			return
		}
		if (usageOpen()) {
			event.preventDefault()
			setUsageOpen(false)
		} else if (skillsOpen()) {
			event.preventDefault()
			setSkillsOpen(false)
		} else if (spawnOpen()) {
			event.preventDefault()
			setSpawnOpen(false)
		} else if (chatAgent() !== undefined) {
			event.preventDefault()
			closeChat()
		}
	}
})

// Keep the engine in its own lazy-loaded chunk; UI and connection status appear first.
void import('./game/boot-game')
	.then(async function startEngine(module) {
		await document.fonts.load('12px "Outfit Variable"')
		module.bootGame()
	})
	.catch(function engineError(error: unknown) {
		const root = document.getElementById('game')
		if (root) {
			const message = document.createElement('p')
			message.className = 'game-load-error'
			message.setAttribute('role', 'alert')
			message.textContent = 'The clearing could not load. Refresh to try again.'
			root.append(message)
		}
		console.error('Game engine failed to load', error)
	})
