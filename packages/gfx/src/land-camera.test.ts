import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PerspectiveCamera, Vector3 } from 'three'

import { LandCamera } from './land-camera.ts'

test('a board is inside the free part of the screen and in front of the far plane, on phones of every size', () => {
    for (const [width, height] of [
        [320, 568],
        [360, 640],
        [375, 667],
        [390, 844],
        [844, 390],
        [1440, 900],
    ] as const) {
        const camera = new PerspectiveCamera()
        const land = new LandCamera(camera, true)
        land.resize(width, height, false)
        land.showBoard(0, 80, 130, 260)
        land.show(0, 0, 0)
        const { room } = land
        for (const x of [-65, 65]) {
            for (const z of [-50, 210]) {
                const corner = new Vector3(x, 0, z).project(camera)
                const right = (corner.x * 0.5 + 0.5) * width
                const down = (0.5 - corner.y * 0.5) * height
                const name = `${width} by ${height}, corner ${x}, ${z}: ${right}, ${down}, depth ${corner.z}`
                assert.ok(corner.z < 1, name)
                assert.ok(right > room.x - 1 && right < room.x + room.width + 1, name)
                assert.ok(down > room.y - 1 && down < room.y + room.height + 1, name)
            }
        }
    }
})
