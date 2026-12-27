import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parse } from './router.ts'

const known = (slug: string) => slug === 'gates' || slug === 'pin-panic'

test('the root is the launcher, with or without slashes', () => {
  for (const p of ['', '/', '//']) assert.deepEqual(parse(p, known), { page: 'home' })
})

test('a known slug is its game, trailing slash or not', () => {
  assert.deepEqual(parse('/gates', known), { page: 'game', slug: 'gates' })
  assert.deepEqual(parse('/gates/', known), { page: 'game', slug: 'gates' })
  assert.deepEqual(parse('/pin-panic', known), { page: 'game', slug: 'pin-panic' })
})

test('anything else is missing', () => {
  for (const p of ['/nope', '/Gates', '/gates/extra', '/assets/x.js', '/../gates', '/gates%20'])
    assert.deepEqual(parse(p, known), { page: 'missing' }, p)
})
