// Loopback load fixture only. Use Node's real WebSocket client in a separate process.
// The server speaks just our two binary frames, without fragmentation or extensions.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { Duplex } from 'node:stream'

import { actions, beatMs } from './hunt.ts'
import { read, World } from './world.ts'

const count = Number(process.argv[2] ?? 1000)
const ticks = Number(process.argv[3] ?? 50)
const clock = () => Number(process.hrtime.bigint()) / 1e6

function serve() {
    const world = new World('reserve', 121)
    const server = createServer()
    const peers: Duplex[] = []
    let input = 0
    let output = 0
    let accepted = 0
    let acks = 0
    let maxMs = 0
    let maxGapMs = 0
    let start = 0
    let prior = 0
    let cpu = process.cpuUsage()

    function report() {
        const ms = clock() - start
        const used = process.cpuUsage(cpu)
        const stats = {
            count,
            ticks,
            ms,
            oneCorePercent: (used.user + used.system) / (ms * 10),
            peakMiB: process.resourceUsage().maxRSS / 1024,
            upBytes: input,
            downBytes: output,
            accepted,
            maxMs,
            maxGapMs,
        }
        process.stdout.write(`${JSON.stringify(stats)}\n`)
        for (const peer of peers) {
            peer.end(Buffer.from([0x88, 0]))
        }
        assert.equal(input, count * ticks * 15)
    }

    function send(id: number, view: DataView) {
        const socket = peers[id - 1]
        assert.ok(socket && socket.writableLength < 65536)
        const frame = Buffer.allocUnsafe(view.byteLength + 4)
        frame.writeUInt16BE(0x827e)
        frame.writeUInt16BE(view.byteLength, 2)
        frame.set(new Uint8Array(view.buffer), 4)
        socket.write(frame)
        if (world.beat) {
            output += frame.length
        }
    }

    function pulse() {
        const now = clock()
        const remaining = start + (world.beat + 1) * beatMs - now
        if (remaining > 0) {
            setTimeout(pulse, Math.ceil(remaining))
            return
        }
        maxGapMs = Math.max(maxGapMs, now - prior)
        prior = now
        world.tick()
        world.frames(send)
        maxMs = Math.max(maxMs, clock() - now)
        if (world.beat < ticks) {
            setTimeout(pulse, Math.max(0, start + (world.beat + 1) * beatMs - clock()))
        }
    }

    function receive(id: number, packet: Buffer) {
        // Nine masked bytes. Reject all other frames except the client's closing handshake.
        if (packet[0] === 0x88) {
            return
        }
        assert.equal(packet.readUInt16BE(), 0x8289)
        for (let i = 0; i < 9; i++) {
            packet.writeUInt8(packet.readUInt8(6 + i) ^ packet.readUInt8(2 + (i % 4)), 6 + i)
        }
        const action = actions[packet.readUInt8(14)]
        const beat = packet.readUInt32BE(6)
        if (beat === ticks) {
            acks++
            if (acks === count) {
                report()
            }
            return
        }
        input += packet.length
        if (action) {
            const due = beat + (action === 'answer' ? 2 : 1)
            if (clock() < start + due * beatMs && world.order(id, packet.readUInt32BE(10), due, action) === 'Queued') {
                accepted++
            }
        }
    }

    server.on('upgrade', (req, socket) => {
        const key = req.headers['sec-websocket-key']
        assert.ok(key)
        const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')
        socket.write(
            'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
                `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
        )
        const id = peers.push(socket)
        world.join(id, id % 2 === 0)
        let rest = Buffer.alloc(0)
        socket.on('data', (data: Buffer) => {
            rest = Buffer.concat([rest, data])
            while (rest.length >= 15) {
                receive(id, rest.subarray(0, 15))
                rest = rest.subarray(15)
            }
        })
        if (id === count) {
            server.close()
            world.frames(send)
            cpu = process.cpuUsage()
            start = clock()
            prior = start
            pulse()
        }
    })
    server.listen(0, '127.0.0.1', () => {
        const addr = server.address()
        assert.ok(addr !== null && typeof addr !== 'string')
        process.send?.(addr.port)
    })
}

function clients(port: number) {
    let complete = 0
    function connect() {
        const socket = new WebSocket(`ws://127.0.0.1:${port}`)
        socket.binaryType = 'arraybuffer'
        let expected = 0
        socket.addEventListener('message', (event) => {
            assert.ok(event.data instanceof ArrayBuffer)
            const frame = new DataView(event.data)
            const beat = frame.getUint32(0)
            assert.equal(beat, expected++)
            const me = read(frame, 0)
            const command =
                !me.started || !me.hp || !me.ram
                    ? 'hunt'
                    : me.bells && !me.muted && me.due === beat + 2
                      ? 'answer'
                      : me.food && me.hp <= 22
                        ? 'eat'
                        : me.charge === 3 && !me.armed
                          ? 'flare'
                          : undefined
            const out = new DataView(new ArrayBuffer(9))
            out.setUint32(0, beat)
            out.setUint32(4, frame.getUint32(4))
            out.setUint8(8, command ? actions.indexOf(command) : 255)
            socket.send(out)
            if (beat === ticks) {
                complete++
            }
        })
        socket.addEventListener('error', () => {
            throw new Error('Lost socket')
        })
    }
    for (let i = 0; i < count; i++) {
        connect()
    }
    return () => assert.equal(complete, count)
}

if (process.argv[4] === 'serve' && process.send) {
    serve()
} else {
    const child = fork(import.meta.filename, [String(count), String(ticks), 'serve'])
    const timer = setTimeout(
        () => {
            child.kill()
        },
        ticks * beatMs + 15000,
    )
    let check: (() => void) | undefined
    child.once('message', (port: number) => {
        check = clients(port)
    })
    child.once('exit', (code) => {
        clearTimeout(timer)
        assert.equal(code, 0)
        assert.ok(check)
        check()
    })
}
