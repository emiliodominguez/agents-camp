import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isOriginAllowed, parseAllowedOrigins } from '../server/network'

test('pages from this machine and clients outside a browser connect', function local() {
	for (const origin of [undefined, 'http://localhost:5180', 'http://127.0.0.1:4173', 'http://[::1]:5180']) {
		assert.equal(isOriginAllowed(origin, []), true, String(origin))
	}
})

test('pages from anywhere else are refused', function remote() {
	for (const origin of ['https://example.com', 'http://localhost.example.com', 'http://192.168.1.20:5180', 'null', '']) {
		assert.equal(isOriginAllowed(origin, []), false, origin)
	}
})

test('an origin allowed on purpose connects, compared exactly', function allowed() {
	const origins = parseAllowedOrigins(' http://192.168.1.20:5180, ,http://camp.local:5180')

	assert.deepEqual(origins, ['http://192.168.1.20:5180', 'http://camp.local:5180'])
	assert.equal(isOriginAllowed('http://192.168.1.20:5180', origins), true)
	assert.equal(isOriginAllowed('http://192.168.1.20:9999', origins), false)
})
