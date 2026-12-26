import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { dice } from '../mesh.ts'
import { Ledger } from './ledger.ts'
import type { Request } from './ledger.ts'

const random = dice(9924)
function open(path = ':memory:') {
    const book = new Ledger(path)
    book.db.exec(`
        INSERT INTO purse VALUES (1,10),(2,30),(3,5);
        INSERT INTO good (id,cargo,owner) VALUES (1,1,1),(2,0,NULL);
    `)
    return book
}

const offer = { actor: 1, body: [1, 'offer', 1, 0, 2, 18] }
const buy = { actor: 2, body: [2, 'accept', 1, 1] }
const take = { actor: 1, body: [3, 'take', 2, 0] }

function state(book: Ledger) {
    const { db } = book
    return [db.prepare('SELECT * FROM good ORDER BY id').all(), db.prepare('SELECT * FROM purse ORDER BY actor').all()]
}

test('tied claims have one ticket per person, one winner, both replies survive retry', () => {
    const wins: [number, number] = [0, 0]
    for (let i = 0; i < 100; i++) {
        const book = open()
        const batch = [take, take, take, { ...take, actor: 2 }]
        const result = book.settle(batch, random)
        assert.deepEqual(book.settle(batch, random), result)
        const first = result[0] === 'Taken'
        assert.deepEqual(result, first ? ['Taken', 'Taken', 'Taken', 'Stale'] : ['Stale', 'Stale', 'Stale', 'Taken'])
        const owner = first ? 1 : 2
        assert.equal(book.db.prepare('SELECT owner FROM good WHERE id=2').get()?.['owner'], owner)
        if (first) {
            wins[0]++
        } else {
            wins[1]++
        }
        book.db.close()
    }
    assert.ok(wins.every((n) => n > 30))
})

test('no substitution, spoofed seller, double sale, changed price, or loss of cargo mark', () => {
    const book = open()
    const send = (request: Request) => book.settle([request], random)[0]
    for (const body of [
        null,
        {},
        [1, 'take', 1, 0, 1],
        [1, 'offer', 1, 0, 2, -1],
        [1, 'offer', 1, 0, 2, 0.2],
        [1, 'offer', 1, 0, 2, Infinity],
        [1, 'offer', 1, 0, 2, '3'],
    ]) {
        assert.equal(send({ actor: 1, body }), 'Invalid')
    }
    assert.equal(send({ ...offer, actor: 3 }), 'Refused')
    assert.equal(send(offer), 'Offered')
    assert.equal(send({ ...offer, body: [1, 'offer', 1, 0, 2, 0] }), 'Conflict')
    assert.equal(send({ ...buy, actor: 3 }), 'Refused')
    assert.equal(send({ actor: 1, body: [2, 'drop', 1, 1] }), 'Refused')
    assert.equal(send({ actor: 1, body: [3, 'offer', 1, 1, 3, 1] }), 'Refused')
    assert.equal(send({ ...buy, body: [2, 'accept', 1, 1, 0] }), 'Invalid')
    assert.equal(send(buy), 'Taken')
    assert.equal(send(buy), 'Taken')
    assert.equal(send({ ...buy, body: [3, 'accept', 1, 1] }), 'Stale')
    const [items, purses] = state(book)
    assert.deepEqual(
        items?.map((row) => [row['owner'], row['cargo']]),
        [
            [2, 1],
            [null, 0],
        ],
    )
    assert.deepEqual(
        purses?.map((row) => row['coins']),
        [28, 12, 5],
    )
    book.db.close()
})

test('full bag keeps the offer and both purses intact, another claim still commits', () => {
    const book = open()
    book.db.exec(
        `INSERT INTO good(id,cargo,owner) VALUES ${Array.from({ length: 11 }, (_, i) => `(${i + 3},0,2)`).join(',')}`,
    )
    book.settle([offer], random)
    const before = state(book)
    assert.deepEqual(book.settle([buy], random), ['Full'])
    assert.deepEqual(state(book), before)
    assert.deepEqual(book.settle([{ ...buy, body: [3, 'accept', 1, 1] }, take], random), ['Full', 'Taken'])
    book.db.close()
})

// Run this file as a child too, so a crash cannot execute a catch, rollback, or close.
const [, , mode, path, point] = process.argv
if (mode === 'crash' && path) {
    const book = new Ledger(path)
    book.settle([buy], random, (step) => {
        if (step === point) {
            process.kill(process.pid, 'SIGKILL')
        }
    })
    throw new Error('Missed fault')
}

test('process crash: before commit or after commit, never half a trade', () => {
    const dir = mkdtempSync(join(tmpdir(), 'brass-'))
    const points = ['debit', 'credit', 'move', 'receipt', 'commit']
    const example = open()
    example.settle([offer], random)
    const before = state(example)
    example.settle([buy], random)
    const after = state(example)
    example.db.close()
    try {
        for (let i = 0; i < 50; i++) {
            const file = join(dir, String(i))
            const stage = points[i < 5 ? i : Math.floor(random() * 5)] ?? ''
            const book = open(file)
            book.settle([offer], random)
            book.db.close()
            const run = spawnSync(process.execPath, [import.meta.filename, 'crash', file, stage])
            assert.equal(run.signal, 'SIGKILL', String(run.stderr))
            const recovered = new Ledger(file)
            assert.deepEqual(state(recovered), stage === 'commit' ? after : before)
            assert.deepEqual(recovered.settle([buy], random), ['Taken'])
            assert.deepEqual(state(recovered), after)
            recovered.db.close()
        }
    } finally {
        rmSync(dir, { recursive: true })
    }
})

test('a large revision cannot strand a sale or give a stale claimant a second ticket', () => {
    const book = open()
    book.db.exec('UPDATE good SET version=1000000000 WHERE id=1')
    const sale = { actor: 1, body: [5, 'offer', 1, 1e9, 2, 18] }
    assert.deepEqual(book.settle([offer, sale], random), ['Stale', 'Busy'])
    assert.deepEqual(book.settle([{ ...sale, body: [6, 'offer', 1, 1e9, 2, 18] }], random), ['Offered'])
    assert.deepEqual(book.settle([{ actor: 2, body: [2, 'accept', 1, 1e9 + 1] }], random), ['Taken'])
    book.db.close()
})

test('an automatic SQLite rollback preserves the original error and retry', () => {
    const book = open()
    book.settle([offer], random)
    const before = state(book)
    assert.throws(
        () =>
            book.settle([buy], random, (step) => {
                if (step === 'move') {
                    book.db.exec('INSERT OR ROLLBACK INTO purse VALUES (1,0)')
                }
            }),
        /UNIQUE/u,
    )
    assert.deepEqual(state(book), before)
    assert.deepEqual(book.settle([buy], random), ['Taken'])
    book.db.close()
})
