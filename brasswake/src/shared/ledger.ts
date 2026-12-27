import { bagSize } from '../bag/carry.ts'
import { DatabaseSync } from 'node:sqlite'

// One yard, single items and one stack of coins. An offer stays in the seller's bag.
// The dispatcher supplies actor from the connection, only body crosses the wire.
export interface Request {
    actor: number
    body: unknown
}
export type Fault = (where: 'debit' | 'credit' | 'move' | 'receipt' | 'commit') => void

const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

function parse(body: unknown) {
    if (!Array.isArray(body)) {
        return null
    }
    const values: unknown[] = body
    const [seq, verb, id, version, buyer, price] = values
    if (!natural(seq) || !natural(id) || !natural(version)) {
        return null
    }
    if (verb === 'offer' && body.length === 6 && natural(buyer) && natural(price) && price <= 1e9) {
        return { seq, verb, id, version, buyer, price } as const
    }
    if (body.length === 4 && (verb === 'take' || verb === 'accept' || verb === 'drop' || verb === 'cancel')) {
        return { seq, verb, id, version } as const
    }
    return null
}

type Command = NonNullable<ReturnType<typeof parse>>

export class Ledger {
    readonly db
    constructor(path: string) {
        this.db = new DatabaseSync(path)
        this.db.exec(`
            PRAGMA busy_timeout=3000;
            PRAGMA synchronous=FULL;
            PRAGMA foreign_keys=ON;
            BEGIN IMMEDIATE;
            CREATE TABLE IF NOT EXISTS purse (
                actor INTEGER PRIMARY KEY, coins INTEGER NOT NULL CHECK(coins BETWEEN 0 AND 1000000000)
            ) STRICT;
            CREATE TABLE IF NOT EXISTS good (
                id INTEGER PRIMARY KEY, cargo INTEGER NOT NULL, owner INTEGER REFERENCES purse,
                version INTEGER NOT NULL DEFAULT 0, buyer INTEGER REFERENCES purse, price INTEGER,
                CHECK((buyer IS NULL AND price IS NULL) OR
                    (owner IS NOT NULL AND buyer IS NOT NULL AND buyer <> owner AND price IS NOT NULL AND price >= 0))
            ) STRICT;
            CREATE TABLE IF NOT EXISTS receipt (
                actor INTEGER REFERENCES purse, seq INTEGER, body TEXT NOT NULL, result TEXT NOT NULL,
                PRIMARY KEY(actor,seq)
            ) STRICT;
            COMMIT;
        `)
    }

    // The authority closes the tick, then draws lots. Exactly one ticket per actor, even on retry.
    settle(requests: Request[], random: () => number, fault?: Fault) {
        const db = this.db
        const answers = requests.map(() => 'Invalid')
        const lottery = new Map<number, { command: Command; indices: number[]; current: boolean }>()
        const save = db.prepare('INSERT INTO receipt VALUES (?,?,?,?)')
        db.exec('BEGIN IMMEDIATE')
        try {
            for (const [i, { actor, body }] of requests.entries()) {
                const command = parse(body)
                if (!command || !natural(actor) || !db.prepare('SELECT 1 FROM purse WHERE actor=?').get(actor)) {
                    continue
                }
                const old = db.prepare('SELECT * FROM receipt WHERE actor=? AND seq=?').get(actor, command.seq)
                if (old) {
                    answers[i] = old['body'] === JSON.stringify(command) ? String(old['result']) : 'Conflict'
                    continue
                }
                const prior = lottery.get(actor)
                if (prior) {
                    if (JSON.stringify(command) === JSON.stringify(prior.command)) {
                        prior.indices.push(i)
                    } else if (command.seq === prior.command.seq) {
                        answers[i] = 'Conflict'
                    } else {
                        save.run(actor, command.seq, JSON.stringify(command), 'Busy')
                        answers[i] = 'Busy'
                    }
                    continue
                }
                const current = Boolean(
                    db.prepare('SELECT 1 FROM good WHERE id=? AND version=?').get(command.id, command.version),
                )
                lottery.set(actor, { command, indices: [i], current })
            }
            const tickets = [...lottery.keys()]
            while (tickets.length > 0) {
                const [actor] = tickets.splice(Math.floor(random() * tickets.length), 1)
                const ticket = actor === undefined ? undefined : lottery.get(actor)
                if (actor === undefined || !ticket) {
                    throw new Error('Invalid draw')
                }
                const { command, indices } = ticket
                db.exec('SAVEPOINT exchange')
                const result = ticket.current ? this.apply(actor, command, fault) : 'Stale'
                db.exec('RELEASE exchange')
                save.run(actor, command.seq, JSON.stringify(command), result)
                fault?.('receipt')
                for (const i of indices) {
                    answers[i] = result
                }
            }
            db.exec('COMMIT')
        } catch (error) {
            if (db.isTransaction) {
                db.exec('ROLLBACK')
            }
            throw error
        }
        fault?.('commit')
        return answers
    }

    private apply(actor: number, order: Command, fault?: Fault) {
        const db = this.db
        const { id, version, verb } = order
        // Never emit an unrepresentable revision or open an offer that cannot be canceled.
        if (version >= Number.MAX_SAFE_INTEGER - Number(verb === 'offer' || verb === 'drop')) {
            return 'Exhausted'
        }
        const item = db.prepare('SELECT * FROM good WHERE id=? AND version=?').get(id, version)
        if (!item) {
            return 'Stale'
        }
        const owner = item['owner']
        const buyer = item['buyer']
        const price = item['price']
        if (verb === 'offer') {
            if (
                owner !== actor ||
                buyer !== null ||
                actor === order.buyer ||
                !db.prepare('SELECT 1 FROM purse WHERE actor=?').get(order.buyer)
            ) {
                return 'Refused'
            }
            db.prepare('UPDATE good SET buyer=?, price=?, version=version+1 WHERE id=?').run(
                order.buyer,
                order.price,
                id,
            )
            return 'Offered'
        }
        if (verb === 'cancel' || verb === 'drop') {
            if (owner !== actor || (verb === 'drop') !== (buyer === null)) {
                return 'Refused'
            }
            db.prepare('UPDATE good SET owner=?, buyer=NULL, price=NULL, version=version+1 WHERE id=?').run(
                verb === 'drop' ? null : actor,
                id,
            )
            return verb === 'drop' ? 'Dropped' : 'Canceled'
        }
        if (verb === 'accept') {
            if (buyer !== actor || typeof price !== 'number' || typeof owner !== 'number') {
                return 'Refused'
            }
            const paid = db
                .prepare('UPDATE purse SET coins=coins-? WHERE actor=? AND coins>=?')
                .run(price, actor, price)
            if (paid.changes === 0) {
                return 'Short'
            }
            fault?.('debit')
            const got = db
                .prepare('UPDATE purse SET coins=coins+? WHERE actor=? AND coins<=?')
                .run(price, owner, 1e9 - price)
            if (got.changes === 0) {
                db.exec('ROLLBACK TO exchange')
                return 'Full'
            }
            fault?.('credit')
        } else if (owner !== null) {
            return 'Refused'
        }
        db.prepare('UPDATE good SET owner=?, buyer=NULL, price=NULL, version=version+1 WHERE id=?').run(actor, id)
        fault?.('move')
        const full = db
            .prepare(`SELECT 1 FROM purse WHERE actor=? AND
            (coins>0)+(SELECT count(*) FROM good WHERE owner=?)>${bagSize}`)
            .get(actor, actor)
        if (full) {
            // Undo just this exchange. Other claims in the same tick must still settle.
            db.exec('ROLLBACK TO exchange')
            return 'Full'
        }
        return 'Taken'
    }
}
