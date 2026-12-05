import assert from 'node:assert/strict'
import { test } from 'node:test'

import { mergeSlices, parseSlice } from './report.ts'
import type { SliceReport } from './report.ts'

const ok = (name: string, seconds = 5): { name: string; seconds: number; problems: string[] } => ({
    name,
    seconds,
    problems: [],
})
const FIRST: SliceReport = { slice: 1, of: 2, results: [ok('flow-hook', 30), ok('flow-lens')] }
const SECOND: SliceReport = { slice: 2, of: 2, results: [ok('siege-hook', 90), ok('siege-lifecycle')] }

test('slices that all passed merge into no problems, with every check counted', () => {
    const merged = mergeSlices([SECOND, FIRST], 2)
    assert.deepEqual(merged.problems, [])
    assert.match(merged.markdown, /Capture: passed/u)
    assert.match(merged.markdown, /4 checks in 2 slice\(s\), 2\.2 minutes/u)
    assert.match(merged.markdown, /Slowest, in seconds: siege-hook 90, flow-hook 30/u)
})

test("a check's problems are carried over under its name", () => {
    const failed = { name: 'siege-hook', seconds: 180, problems: ['towers = 29, expected 30..30', 'blank canvas'] }
    const merged = mergeSlices([FIRST, { ...SECOND, results: [failed] }], 2)
    assert.deepEqual(merged.problems, ['siege-hook: towers = 29, expected 30..30', 'siege-hook: blank canvas'])
    assert.match(merged.markdown, /Capture: 2 problem\(s\)/u)
})

test('a slice that never reported is a problem, not a pass', () => {
    assert.deepEqual(mergeSlices([FIRST], 2).problems, ['slice 2 of 2: 0 reports, expected one'])
    assert.equal(mergeSlices([], 3).problems.length, 3)
})

test('a slice from another plan, or a check that ran twice, is a problem', () => {
    const stray: SliceReport = { slice: 3, of: 3, results: [] }
    assert.deepEqual(mergeSlices([FIRST, SECOND, stray], 2).problems, ['slice 3 of 3 does not belong to a run of 2'])
    const again: SliceReport = { ...SECOND, results: [ok('flow-hook')] }
    assert.deepEqual(mergeSlices([FIRST, again], 2).problems, ['flow-hook: ran in more than one slice'])
})

test('parseSlice reads back what a slice wrote, and refuses anything else', () => {
    assert.deepEqual(parseSlice(JSON.stringify(FIRST)), FIRST)
    assert.equal(parseSlice('{"slice": 1, "of": 2}'), null)
    assert.equal(parseSlice('{"slice": 1, "of": 2, "results": [{"name": "flow-hook"}]}'), null)
    assert.equal(parseSlice('not json'), null)
})
