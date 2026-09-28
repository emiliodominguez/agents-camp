import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

const root = 'public/assets/woodland'
const objects = [
	['house-1', 118, 130],
	['house-2', 112, 134],
	['tent-1', 88, 84],
	['tent-2', 84, 82],
	['tree-1', 88, 112],
	['tree-2', 74, 120],
	['bush', 32, 30],
	['campfire', 36, 40],
	['lamp', 28, 62],
	['sign', 36, 45],
	['chest', 30, 28],
	['fence', 54, 30],
	['mushrooms', 23, 24],
	['flowers', 26, 22],
	['rock', 32, 26],
	['crystal', 22, 28]
] as const
const rowEdges = [0, 364, 704, 1001, 1254]

// Pack the generated artwork; preserve source alpha and nearest-neighbor pixels.
for (const [index, [name, width, height]] of objects.entries()) {
	const row = Math.floor(index / 4)
	const left = Math.round(((index % 4) * 1254) / 4)
	const right = Math.round((((index % 4) + 1) * 1254) / 4)
	const crop = await sharp('assets/source/woodland-objects.png')
		.extract({ left, top: rowEdges[row], width: right - left, height: rowEdges[row + 1] - rowEdges[row] })
		.png()
		.toBuffer()
	await sharp(crop).trim({ threshold: 12 }).resize(width, height, { fit: 'inside', kernel: 'nearest' }).png().toFile(`${root}/objects/${name}.png`)
}
const characterRows = [0, 386, 720, 1086]
for (let column = 0; column < 4; column += 1) {
	const directory = `${root}/characters/${column + 1}`
	await mkdir(directory, { recursive: true })
	for (const [row, direction] of ['d', 's', 'u'].entries()) {
		const crop = await sharp('assets/source/woodland-characters.png')
			.extract({ left: column * 362, top: characterRows[row], width: 362, height: characterRows[row + 1] - characterRows[row] })
			.png()
			.toBuffer()
		const sprite = await sharp(crop).trim({ threshold: 12 }).resize(36, 42, { fit: 'inside', kernel: 'nearest' }).png().toBuffer()
		const metadata = await sharp(sprite).metadata()
		const left = Math.floor((48 - metadata.width!) / 2)
		const top = 46 - metadata.height!
		await sharp({ create: { width: 48, height: 48, channels: 4, background: '#00000000' } })
			.composite([{ input: sprite, left, top }])
			.png()
			.toFile(`${directory}/${direction}_idle.png`)
		await sharp({ create: { width: 192, height: 48, channels: 4, background: '#00000000' } })
			.composite(
				[0, 1, 2, 1].map(function frame(bob, frameIndex) {
					return { input: sprite, left: left + frameIndex * 48, top: top - bob }
				})
			)
			.png()
			.toFile(`${directory}/${direction}_walk.png`)
	}
}
console.log('Prepared 16 world sprites and 24 directional character strips.')
