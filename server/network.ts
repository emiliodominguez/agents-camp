/**
 * The only address the backend listens on. Every client can run commands through
 * an agent and none has to log in, so the backend is never reachable from the network.
 */
export const listenHost = '127.0.0.1'

/** Hostnames a page served from this machine can have. */
const localHostnames = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Read the extra browser origins allowed to connect.
 *
 * @param value - Comma-separated origins, such as `http://192.168.1.20:5180`.
 * @returns The origins, without blanks.
 */
export function parseAllowedOrigins(value: string | undefined): string[] {
	return (value ?? '')
		.split(',')
		.map(function trim(origin) {
			return origin.trim()
		})
		.filter(function present(origin) {
			return origin !== ''
		})
}

/**
 * Decide whether a WebSocket upgrade may connect. Browsers always send the page's
 * origin, so this keeps other websites open in the browser from driving agents.
 *
 * @param origin - The request's `Origin` header; absent outside browsers.
 * @param allowedOrigins - Extra origins allowed on purpose.
 * @returns Whether the client may connect.
 */
export function isOriginAllowed(origin: string | undefined, allowedOrigins: readonly string[]): boolean {
	if (origin === undefined || allowedOrigins.includes(origin)) {
		return true
	}

	return URL.canParse(origin) && localHostnames.has(new URL(origin).hostname)
}
