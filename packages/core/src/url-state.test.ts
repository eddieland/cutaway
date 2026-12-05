import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ParamStore, decodeParam } from './url-state.ts'
import type { ParamDef } from './url-state.ts'

const fov: ParamDef = { kind: 'number', id: 'fov', value: 60, min: 20, max: 110, step: 1 }
const cull: ParamDef = { kind: 'bool', id: 'cull', value: true }
const bounds: ParamDef = {
    kind: 'choice',
    id: 'bounds',
    value: 'sphere',
    options: ['sphere', 'box'],
}
const cam: ParamDef = { kind: 'vector', id: 'cam', value: [0, 0, 0], digits: 2 }

function storeFrom(query: string): ParamStore {
    const store = new ParamStore(query)
    for (const def of [fov, cull, bounds, cam]) {
        store.register(def)
    }
    return store
}

test('defaults produce an empty query', () => {
    assert.equal(storeFrom('').toQuery(), '')
})

test('round trip reproduces every value', () => {
    const a = storeFrom('')
    a.set('fov', 75)
    a.set('cull', false)
    a.set('bounds', 'box')
    a.set('cam', [1.234, -5, 0.005])
    const b = storeFrom(a.toQuery())
    assert.equal(b.number('fov'), 75)
    assert.equal(b.bool('cull'), false)
    assert.equal(b.text('bounds'), 'box')
    assert.deepEqual(b.vector('cam'), [1.23, -5, 0.01])
    assert.equal(b.toQuery(), a.toQuery())
})

test('numbers clamp and snap to their step', () => {
    assert.equal(decodeParam(fov, '500'), 110)
    assert.equal(decodeParam(fov, '-3'), 20)
    assert.equal(decodeParam(fov, '60.4'), 60)
    const fine: ParamDef = { kind: 'number', id: 's', value: 0.1, min: 0, max: 1, step: 0.1 }
    assert.equal(decodeParam(fine, '0.30000000000000004'), 0.3)
})

test('malformed values fall back to the default', () => {
    assert.equal(decodeParam(fov, 'abc'), 60)
    assert.equal(decodeParam(fov, ''), 60)
    assert.equal(decodeParam(cull, 'yes'), true)
    assert.equal(decodeParam(bounds, 'cone'), 'sphere')
    assert.deepEqual(decodeParam(cam, '1_2'), [0, 0, 0])
    assert.deepEqual(decodeParam(cam, '1_x_3'), [0, 0, 0])
})

test('set notifies once per real change', () => {
    const store = storeFrom('')
    const seen: string[] = []
    store.changed.on((id) => {
        seen.push(id)
    })
    store.set('fov', 61)
    store.set('fov', 61)
    store.set('fov', 61.2)
    store.setQuiet('cam', [1, 2, 3])
    assert.deepEqual(seen, ['fov'])
})

test('foreign parameters are kept only when asked for', () => {
    const store = storeFrom('x=02-frozen-frustum&junk=1&fov=90')
    assert.equal(store.toQuery(['x']), 'x=02-frozen-frustum&fov=90')
})

test('registering the same id twice is an error', () => {
    const store = storeFrom('')
    assert.throws(() => store.register(fov))
})

test('apply sets what a query names, notifies once per change and ignores the rest', () => {
    const store = storeFrom('fov=40')
    const changed: string[] = []
    store.changed.on((id) => {
        changed.push(id)
    })
    store.apply('fov=40&cull=0&bounds=box&nope=1')
    assert.equal(store.bool('cull'), false)
    assert.equal(store.text('bounds'), 'box')
    assert.deepEqual(changed, ['cull', 'bounds'])
})

test('text is carried as written, and anything unsafe or too long falls back to the default', () => {
    const save: ParamDef = { kind: 'text', id: 'save', value: '', maxLength: 8 }
    assert.equal(decodeParam(save, 'AQ-_z0'), 'AQ-_z0')
    assert.equal(decodeParam(save, 'a b'), '')
    assert.equal(decodeParam(save, 'a&b=1'), '')
    assert.equal(decodeParam(save, '123456789'), '')
    const store = new ParamStore('save=AQID')
    store.register(save)
    assert.equal(store.text('save'), 'AQID')
    store.setQuiet('save', 'BBBB')
    assert.equal(store.toQuery(), 'save=BBBB')
})
