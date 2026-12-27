import assert from 'node:assert/strict'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { RESERVED, SLUG } from '../router.ts'
import { GAMES } from './registry.ts'

const HEX = /^#[0-9a-f]{6}$/i

test('the launcher has room for every game: between 1 and 12', () => {
  assert.ok(GAMES.length >= 1 && GAMES.length <= 12, `${GAMES.length} games`)
})

test('every slug is a clean path, unique, and not one the site needs', () => {
  const seen = new Set<string>()
  for (const g of GAMES) {
    assert.match(g.slug, SLUG, g.slug)
    assert.ok(!RESERVED.has(g.slug), `${g.slug} is reserved`)
    assert.ok(!seen.has(g.slug), `${g.slug} twice`)
    seen.add(g.slug)
  }
})

test('every game folder is in the registry, and every slug has its folder', () => {
  const dir = import.meta.dirname
  const folders = readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory())
  assert.deepEqual(folders.sort(), GAMES.map((g) => g.slug).sort())
})

test('every card has what the launcher and the header show', () => {
  for (const g of GAMES) {
    assert.ok(g.title.length > 0 && g.title.length <= 18, `${g.slug}: title "${g.title}" (18 at most, it sits in the header)`)
    assert.ok(g.caption === g.caption.toUpperCase(), `${g.slug}: the caption is in capitals`)
    assert.ok(g.caption.length <= 28, `${g.slug}: caption "${g.caption}" (28 at most, it sits on the card)`)
    assert.ok(g.pitch.endsWith('.'), `${g.slug}: the pitch is a sentence`)
    assert.ok(g.howTo.length >= 2 && g.howTo.length <= 4, `${g.slug}: two to four steps`)
    for (const c of Object.values(g.colors)) assert.match(c, HEX, `${g.slug}: colour ${c}`)
  }
})

test('every picture is one SVG with the card viewBox and nothing that runs', () => {
  for (const g of GAMES) {
    assert.ok(g.art.startsWith('<svg viewBox="0 0 160 200"'), g.slug)
    assert.ok(g.art.endsWith('</svg>') && g.art.split('<svg').length === 2, g.slug)
    assert.doesNotMatch(g.art, /<script|\son\w+=|href=/i, g.slug)
    assert.doesNotMatch(g.art, /\bNaN\b|\bundefined\b/, `${g.slug}: a number went wrong`)
  }
})
