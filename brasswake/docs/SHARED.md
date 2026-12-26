# Brasswake · One yard

**Allow two ticks to queue Answer.** In `/workshop/shared.html`, try Pip at 400 ms each way, then replay the same rolls
under Last tick. Watch the other hunter over the rail. Each hunter can Answer their own ram. First surviving kill takes
the brass, ties by lot. This tests a race, separate from [the shared ram](COMBAT.md). The prize is a verdict only.

```text
Lark ⇄ direct ─┐  orders in       one 600 ms clock
Pip  ⇄ delayed ┴────────────────→ ├─ west yard owns seats, ram fights, dice, prize
                  snapshots out   └─ east yard owns its own set
trusted seat + goods intent ────→ SQLite writer owns goods, purses, receipts
```

Both panes and the socket test use [one world](../src/shared/world.ts). Goods run separately. The local page exposes its
clock and seeds. Live play would need private unpredictable rolls and a server-bound identity per connection.

## What the line costs

Show selection, Sending, interpolated tiles and scheduled tells immediately. Wait for confirmation of orders, hits,
consumables, death and ownership. Target locks on the next tick at receipt. Other orders name a tick. First valid order
per seat received **before** that boundary wins. Ignore client time. Late shows the closed tick and keeps the bell, with
no carry. An on-time misread spends it. [The original resolver](../src/combat/bout.ts) gives a surviving attacker a sure
hit.

**Correct Answers lost solely to the line**, by one-way delay

| Rule           |  0 ms | 40 ms | 100 ms | 200 ms | 400 ms | First >5% |
| -------------- | ----: | ----: | -----: | -----: | -----: | --------: |
| Last tick      | 0.36% | 1.78% |  3.91% | 87.34% |   100% |    114 ms |
| Local clock    | 0.09% | 0.52% |  1.20% |  2.03% | 88.23% |    246 ms |
| Two-tick queue |    0% |    0% |     0% |  0.01% |  3.91% |    414 ms |

[10,000 paired openings](../src/shared/line.test.ts) per cell. Same dice, first stomp on 5, uniform 180–350 ms reaction.
All clean controls went first. Losing priority counts, missing a roll doesn't. Each way, even at zero, add uniform ±30
ms jitter and independently 2% loss costing a 250 ms retry. Floor at zero. No bursts, rendering or clock drift.

Last tick fits two trips and reaction into 600 ms. Clock gets the warning on 3 and reveals it on 4 or receipt, whichever
is later. Queue shows it on receipt and accepts an order up to two ticks ahead for that stomp.

I allow **5%** loss. Last column takes the 501st smallest first-late delay, to the millisecond. Last tick fails at 200
on this grid. Queue survives 400, barely. Use it for committed creature tells. At 400, other next-tick orders already
face an 800 ms round trip. Buffer routine food and Flare next. Lengthen essential one-tick reads, keep the
[sheltered route](SKILLS.md), never backdate a prize claim.

## One square

Both yards finish N before moving hunter, pursuing ram, dice and orders together in memory. The yard changes the seat's
epoch to reject old orders on N+1. [Test](../src/shared/world.test.ts) crosses on 4 and rings on 5. Each snapshot
replaces the visible set with self and nearest seats on this rail. Everyone gets yard count and winner.

| People | Desktop bytes | Phone bytes | Mixed down/tick | CPU, one core | Peak MiB | Max work ms | Max gap ms |
| -----: | ------------: | ----------: | --------------: | ------------: | -------: | ----------: | ---------: |
|     50 |           616 |         208 |          20,800 |         2.41% |     67.2 |        38.2 |      645.7 |
|    300 |           784 |         208 |         150,000 |         3.76% |     86.6 |        27.0 |      612.3 |
|  1,000 |           784 |         208 |         500,000 |         8.67% |    129.8 |        65.5 |      602.3 |

16 bytes of header + 12 per hunter and ram, cap 64 or 16 including self. Uncapped 1,000 would cost 12,016 bytes per
viewer. Mixed is half each plus 4 bytes WebSocket framing. Phone down 353 B/s. Up 9 + 6 masked bytes per tick.

[Loopback](../src/shared/bench.ts), Node 26.15.1, EPYC 9V74, four-core quota. Separate server, 50 ticks per size. All
bots checked every tick. They hunted, rang, ate, flared and restarted as able. At 1,000, 25 MB down and 0.75 MB up in 30
s. CPU through final acknowledgment, peak RSS including startup. Work spans simulation through queuing writes. Gap is
start to start. An earlier 300-bot run reached 111.5 ms work. Short samples. Bytes exclude join, final ack and TCP/TLS.
No storage, slow readers or physical phones. Local binary frames only.

## One owner per good

[Ledger](../src/shared/ledger.ts) tests single goods in one yard. One row per ID with owner or ground and cargo mark.
One ticket per actor on tied ticks. First valid take wins. Offers stay in the seller's twelve places. Recheck revision,
buyer, money and capacity in draw order. Earlier sales can fund later purchases. Commit owner, both purses and reply
together. Same actor and request ID gets the saved reply. Changed contents conflict.

[100 draws and 50 process kills](../src/shared/ledger.test.ts) during payment, transfer, receipt or after commit. Zero
duplicates, missing goods or lost coins on retry. Two fresh readers ran 400 four-player ticks and 300 two-process races.
Fixed extra tickets on stale bids, a revision limit stranding goods, a masked disk-full error and a startup race. Take
the write lock before creating tables. Both openers passed 96 repeat starts. Split stacks, cross-yard trades, disk
destruction and durable loot remain untested.

## A hobby month

**All prices and platform limits from memory, USD estimates.** Assume 30 evenings of four hours, one hot yard per 50
people or part, one input per tick. Light storage within included allowances. Excludes tax and operator time.

| Concurrent | Small VPS | Cloudflare Durable Objects |
| ---------: | --------: | -------------------------: |
|          5 |        $8 |                         $5 |
|         50 |        $8 |                      $5.12 |
|        500 |        $8 |                      $9.30 |

- **Start on one machine.** Budget $6 for two shared cores, 4 GB and 1 TB transfer, $2 for backups. At 500 in one
  square, about 180 GB down. Stop empty yard timers, keep paying for the box. One bad disk, full send queue or blocking
  ledger can stall everyone. Nightly SQLite online backup off-site, ship committed changes between, rehearse restore and
  replay. Start the new binary alongside, drain at a tick, checkpoint fights and outstanding receipts, release the sole
  writer, resume by epoch and reconnect with last seen tick. Keep one old wire version.
- **Edge alternative.** $5 base, 720,000 messages/player, 20 incoming per billed request, 1M included then $0.15/M. Each
  hot actor costs 54,000 GB-s at 128 MiB, 400,000 included then $12.50/M GB-s. Assume free outbound and direct
  WebSockets. Stop timers and hibernate when quiet. A ticking actor stays billable. Around 1,000 requests/s per object
  leaves little burst room. State and sockets share isolate memory. A remote goods owner adds a trip. Use SQLite
  point-in-time recovery plus independent exports. Roll one yard at a time with compatible snapshots, resume sockets on
  wake or reconnect. An eviction can interrupt a tick. Neither rollout is implemented.

## Three cheap changes now

1. Keep [bout](../src/combat/bout.ts) and [Flask](../src/skills/cut.ts) runnable in Node. Move dice out of mesh and
   expose the tick, random state, pending orders and yielded tile as replayable data before more closures hide them.
   [Market](../src/skills/market.ts) runs headless but imports a large eager study from [loads](../src/skills/loads.ts).
2. Put intents and snapshots between rules and drawing. [play](../src/combat/play.ts), [bank](../src/skills/bank.ts) and
   both [bag](../src/bag/page.ts) and [island](../src/island/page.ts) pages still drive local time or mutate play from
   clicks. [life](../src/life.ts) couples movement to the scene and splats. Keep animation, input and sound local.
3. Give goods stable IDs, origin and revision now. [Run](../src/bag/run.ts) and [Passage](../src/island/passage.ts) are
   deterministic mutable models with different slot and stock semantics. Unify their capacity and spending checks behind
   the writer before adding more recipes. Never trust a page's inventory diff.

Skip global broadcast, rollback combat, distributed trading, accounts and chat. Reconsider if phones lose over 5% with
the queue, a 500-player soak with writes and stalled readers misses a tick, or recovery loses one item.

```sh
s=src/shared
node --test "$s"/*.test.ts
for n in 50 300 1000; do node "$s/bench.ts" "$n" 50; done
npm run dev
```
