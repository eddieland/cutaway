import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { Quality } from './quality.ts'

test('The initial window chooses a tier. A later run of late frames drops one level.', () => {
    for (const [interval, expected] of [
        [16.7, 2],
        [21, 1],
        [33.3, 0],
    ] as const) {
        const q = new Quality()
        for (let i = 0; i < Math.ceil(1800 / interval); i++) {
            q.sample(interval)
        }
        assert.equal(q.level, expected)
        for (let i = 0; i < 40; i++) {
            q.sample(33)
        }
        assert.equal(q.level, Math.max(0, expected - 1))
    }
})
test('Manual choice persists until auto is selected again', () => {
    const q = new Quality()
    q.select(2)
    for (let i = 0; i < 80; i++) {
        q.sample(50)
    }
    assert.equal(q.level, 2)
    q.select(-1)
    for (let i = 0; i < 80; i++) {
        q.sample(50)
    }
    assert.equal(q.level, 0)
})
