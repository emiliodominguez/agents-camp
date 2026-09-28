import assert from 'node:assert/strict'
import sharp from 'sharp'
import { villageTheme } from '../src/themes/village'

const paths = new Map<string, { width?: number; height?: number }>()
for (const sprite of Object.values(villageTheme.sprites)) paths.set(sprite.path, {})
for (const character of villageTheme.characters) {
	for (const direction of ['d', 's', 'u'])
		for (const state of ['idle', 'walk'] as const) {
			paths.set(character.pathPrefix + '/' + direction + character[state].suffix + '.png', {
				width: character.frameSize * character[state].frames,
				height: character.frameSize
			})
		}
}
for (const [path, dimensions] of paths) {
	const metadata = await sharp('public' + path).metadata()
	assert(metadata.hasAlpha, path + ' must retain transparent alpha')
	if (dimensions.width) assert.equal(metadata.width, dimensions.width, path + ' frame strip width')
	if (dimensions.height) assert.equal(metadata.height, dimensions.height, path + ' frame strip height')
}
console.log('Verified ' + paths.size + ' original sprite assets, transparency and animation dimensions.')
