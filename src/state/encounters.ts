import { createSignal } from 'solid-js'
import type { Villager } from '../../shared/agents'

/** Locals in the visible region; encountering them does not create backend data. */
const [residents, setResidentsSignal] = createSignal<Villager[]>([])
export { residents }

/** Publish the current region's generated residents.
 * @param next - People positioned by the scene at their encounter slots.
 */
export function setResidents(next: Villager[]): void {
	setResidentsSignal(next)
}

/** Find a local before their first conversation has registered them on the server.
 * @param id - Stable generated resident id.
 * @returns The current local, if present.
 */
export function localById(id: string): Villager | undefined {
	return residents().find(function matches(resident) {
		return resident.id === id
	})
}
