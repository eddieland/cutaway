import assert from 'node:assert/strict'
import { test } from 'node:test'

import { stress } from './cost.ts'
import { rate } from './forge.ts'
import { Mixer, note } from './mix.ts'
import { PlaceScore, places } from './place.ts'
import type { Place } from './place.ts'
import { spectrum } from './plots.ts'
import { render } from './render.ts'
import { cues, signal } from './voices.ts'
import { threeSeconds, walk } from './walk.ts'

test('300 ticks, all voices, and a five-tick strip from the actual resolver', () => {
    const tour = walk()
    assert.equal(tour.length, 300)
    const heard = new Set(tour.flat().map((n) => n.id))
    for (const id of cues) {
        const pcm = signal(id)
        assert.ok(pcm.every((v) => Number.isFinite(v) && Math.abs(v) < 1))
        assert.ok(pcm.some((v) => Math.abs(v) > 0.01))
        assert.ok(heard.has(id), id)
    }
    const bars = threeSeconds()
    assert.equal(render(bars).length, 3 * rate)
    assert.deepEqual(
        bars.map((row) => row.map((n) => n.id)),
        [
            ['pulse'],
            ['pulse', 'hit', 'heavy', 'rook', 'ready'],
            ['pulse', 'answer', 'hit', 'heavy', 'hurt', 'second'],
            ['pulse', 'miss'],
            ['pulse'],
        ],
    )
})

test('The ear can find the five low modes and hear a hand take the tail away', () => {
    const bins = spectrum(signal('cast'))
    for (const hz of [110, 220, 262, 330, 440]) {
        assert.ok((bins[Math.round((hz * 2048) / rate)] ?? 0) > 0.009)
    }
    assert.ok(
        signal('hand')
            .slice(rate * 0.53)
            .every((x) => Math.abs(x) < 0.001),
    )
    assert.ok(
        signal('cast')
            .slice(rate)
            .some((x) => Math.abs(x) > 0.01),
    )
})

test('No repeated minute of strikes or exact event cycle through ten minutes per place', () => {
    for (const id of Object.keys(places).filter((k): k is Place => Object.hasOwn(places, k))) {
        const score = new PlaceScore()
        const beats = Array.from({ length: 1100 }, () =>
            score
                .beat(id, false, -1, true)
                .map((n) => n.id)
                .join('+'),
        )
        const minutes = new Set<string>()
        for (let i = 0; i <= 1000; i++) {
            minutes.add(beats.slice(i, i + 100).join(','))
        }
        assert.equal(minutes.size, 1001, id)
    }
})

test('Twelve swinging at once leave space for a tell. The mixer holds at twelve and zero levels stay silent', () => {
    const { mix, run } = stress()
    run(20)
    assert.equal(mix.peak, 12)
    assert.ok(mix.stolen > 0)
    assert.ok(mix.rejected >= 9 * 20)
    const m = new Mixer()
    for (let i = 0; i < 12; i++) {
        m.add(note('cast', 'music'), signal('cast'))
    }
    m.add(note('hoof', 'warning'), signal('hoof'))
    assert.equal(m.stolen, 1)
    assert.ok(m.slots.some((v) => v.pcm === signal('hoof')))
    const silent = render(walk().slice(0, 10), { music: 0, effects: 0, phone: true })
    assert.ok(silent.every((v) => v === 0))
})
