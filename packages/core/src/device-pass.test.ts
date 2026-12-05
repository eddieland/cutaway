import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    FrameSeries,
    LONG_FRAME_MS,
    hasPhoneMeasurement,
    matchesOnly,
    pendingSpikes,
    measurementRow,
    passMarkdown,
} from './device-pass.ts'
import type { PassExhibit, PassFacts, PassReport } from './device-pass.ts'

test('percentiles are nearest-rank over the frames pushed', () => {
    const series = new FrameSeries(200)
    for (let i = 1; i <= 100; i++) {
        series.push(i)
    }
    const s = series.summary()
    assert.deepEqual([s.frames, s.p50Ms, s.p95Ms, s.maxMs], [100, 50, 95, 100])
    // 26..100 are over the long-frame line.
    assert.equal(s.longFrames, 100 - LONG_FRAME_MS)
})

test('a summary of a range sees only that range, and leaves the series in order', () => {
    const series = new FrameSeries(10)
    for (const ms of [40, 10, 30, 20]) {
        series.push(ms)
    }
    assert.equal(series.summary(0, 2).maxMs, 40)
    assert.equal(series.summary(1, 2).p50Ms, 10)
    assert.equal(series.summary(2, 4).p50Ms, 20)
    assert.equal(series.summary(3, 3).frames, 0)
    assert.equal(series.summary().p50Ms, 20)
})

test('a full series counts what it could not keep', () => {
    const series = new FrameSeries(3)
    for (let i = 0; i < 5; i++) {
        series.push(16)
    }
    assert.equal(series.length, 3)
    assert.equal(series.dropped, 2)
    series.clear()
    assert.equal(series.length + series.dropped, 0)
})

const facts: PassFacts = {
    label: 'Test Phone',
    userAgent: 'UA',
    backend: 'webgpu',
    tier: 'full',
    adapter: 'vendor, arch',
    features: ['timestamp-query'],
    limits: { maxTextureDimension2D: 8192 },
    gpuTiming: true,
    devicePixelRatio: 3,
    pixelRatio: 2,
    screenCss: [390, 844],
    canvasCss: [390, 760],
    cores: 6,
    memoryGb: 0,
    refreshHz: 60,
}
const frame = { frames: 600, p50Ms: 16.7, p95Ms: 17.4, maxMs: 33.4, longFrames: 2 }
const run: PassExhibit = {
    id: 'frozen-frustum',
    number: 'E2.2',
    title: 'The Frozen Frustum',
    shot: 'hook',
    status: 'ok',
    detail: '',
    frame,
    cpu: { ...frame, p50Ms: 3.21 },
    gpuMs: 4.56,
    passSource: 'gpu',
    passes: [
        { label: 'shadow', p50Ms: 0.31, p95Ms: 0.35, frames: 590 },
        { label: 'scene', p50Ms: 2.1, p95Ms: 2.4, frames: 590 },
    ],
    pixelRatio: 2,
    headlineLabel: 'drawn',
    counters: { headline: 3412, headlineOf: 50_000, drawCalls: 14, cullMs: 1.234 },
}

test('a measurement row has the five columns of the notes template', () => {
    const row = measurementRow(facts, '2026-12-01', run)
    assert.equal(row.split(' | ').length, 5)
    assert.ok(row.startsWith('| Test Phone | 3,412 of 50,000 drawn | 3.2 | 4.6 | '))
    assert.ok(row.includes('p50 16.7, p95 17.4, max 33.4 ms; 2 long of 600'))
    assert.ok(row.includes('drawCalls 14, cullMs 1.23'))
    assert.ok(!row.includes('headlineOf'))
})

test('the report names every place its parts are pasted, and says what was not run', () => {
    const report: PassReport = {
        facts,
        date: '2026-12-01',
        warmS: 3,
        measureS: 10,
        probes: [{ id: 'compute-readback', name: 'c', status: 'pass', detail: 'counted 682' }],
        exhibits: [run, { ...run, id: 'swarm', number: 'E4.1', status: 'skipped', detail: 'needs the full tier' }],
        soak: null,
    }
    const text = passMarkdown(report)
    assert.ok(text.includes('### E2.2 The Frozen Frustum (exhibits/frozen-frustum/NOTES.md)'))
    assert.ok(text.includes('**S0, soak.** Test Phone: not run.'))
    assert.ok(text.includes('**pass** (counted 682)'))
    // The indirect probe was not in the list.
    assert.ok(text.includes('indirect drawing, not run'))
    assert.ok(text.includes('| Test Phone | not measured | | | skipped: needs the full tier'))
    assert.ok(text.includes('| E2.2 | 16.7 | 17.4 | 33.4 | 2 of 600 | 3.2 |'))
    // Passes, largest first, with where the times came from.
    assert.ok(text.includes('Source: GPU timestamp queries.'))
    assert.ok(text.includes('| E2.2 | scene 2.10 / 2.40, shadow 0.31 / 0.35 |'))
})

test('only= is a list: an exhibit passes when its id contains any item', () => {
    assert.equal(matchesOnly('meshlets', ''), true)
    assert.equal(matchesOnly('meshlets', 'mesh'), true)
    assert.equal(matchesOnly('meshlets', 'lights, mesh,engine'), true)
    assert.equal(matchesOnly('bounce', 'lights,mesh,engine'), false)
    // A trailing comma is not an item that matches everything.
    assert.equal(matchesOnly('bounce', 'lights,'), false)
})

test("an exhibit is pending until the device pass has written a row into its notes' Measurements", () => {
    const head =
        '# E9.9\n\n## Measurements\n\n| Device | Headline number | CPU ms | GPU ms | Notes |\n| - | - | - | - | - |\n'
    const agent = '| Headless Chromium (software) | 12 | 1 | n/a | `hook` shot |\n'
    const phone = '| iPhone | 12 | 1.0 | 0.9 | Device pass 2026-12-02, webgpu, shot `hook`. |\n'
    assert.equal(hasPhoneMeasurement('# E9.9\n\nDevice pass 2026-12-02 is mentioned, with no table.\n'), false)
    assert.equal(hasPhoneMeasurement(`${head}${agent}\n## What surprised me\n`), false)
    assert.equal(hasPhoneMeasurement(`${head}${agent}${phone}\n## What surprised me\n`), true)
    // A row in a later section is someone's prose, not a measurement.
    assert.equal(hasPhoneMeasurement(`${head}${agent}\n## Device quirks found\n\n${phone}`), false)
})

test('a guided step is one line under Spikes, with what was said and what was counted', () => {
    const report: PassReport = {
        facts,
        date: '2026-12-04',
        warmS: 3,
        measureS: 10,
        probes: [],
        exhibits: [],
        soak: null,
        guided: [
            {
                spike: 'SW3',
                state: 'infinite?dig=1',
                seconds: 42,
                readyMs: 1234,
                answers: [{ spike: 'SW3', question: 'Did the taps dig where you aimed?', answer: 'yes' }],
                counters: { digs: 9, digsWalking: 4 },
            },
        ],
    }
    const line = passMarkdown(report)
        .split('\n')
        .find((text) => text.startsWith('- **SW3'))
    assert.ok(line?.includes('Did the taps dig where you aimed? **yes**.'))
    assert.ok(line?.includes('digs 9, digsWalking 4'))
})

test('a spike is pending while its box in the roadmap is unticked', () => {
    const roadmap =
        '- [x] **Spike SW2, light.** done\n- [ ] **Spike SW3, one thumb.**\n' +
        '- [ ] **E6.17 Only**\n- [ ] **Spike SR2, rays.**\n'
    assert.deepEqual(pendingSpikes(roadmap), ['SW3', 'SR2'])
})
