// The site's display face, read straight from its font file: each glyph's outline as an exact
// distance field, ready to inflate. TrueType outlines only, which is what Lilita One has.

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { inflateSync } from 'node:zlib'

export interface Glyph {
  /** Advance, with a letter's height near 0.72 and the baseline at y = 0. */
  w: number
  d: (x: number, y: number) => number
}

const FONT = '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff'

function tables(file: string): Map<string, Buffer> {
  const b = readFileSync(file)
  const out = new Map<string, Buffer>()
  for (let i = 0; i < b.readUInt16BE(12); i++) {
    const o = 44 + i * 20
    const [at, packed, full] = [b.readUInt32BE(o + 4), b.readUInt32BE(o + 8), b.readUInt32BE(o + 12)]
    const raw = b.subarray(at, at + packed)
    out.set(b.toString('latin1', o, o + 4), packed < full ? inflateSync(raw) : raw)
  }
  return out
}

export function openFont(file = createRequire(import.meta.url).resolve(FONT)): (ch: string) => Glyph {
  const t = tables(file)
  const cmap = t.get('cmap')!, glyf = t.get('glyf')!, loca = t.get('loca')!, hmtx = t.get('hmtx')!
  const em = t.get('head')!.readUInt16BE(18), long = t.get('head')!.readInt16BE(50) === 1
  const wide = t.get('hhea')!.readUInt16BE(34)

  let map = 0
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(4 + i * 8 + 4)
    if (cmap.readUInt16BE(at) === 4) map = at
  }
  const glyphOf = (code: number): number => {
    const n = cmap.readUInt16BE(map + 6) / 2
    for (let i = 0; i < n; i++) {
      const end = cmap.readUInt16BE(map + 14 + i * 2)
      if (code > end) continue
      const start = cmap.readUInt16BE(map + 16 + (n + i) * 2)
      if (code < start) return 0
      const delta = cmap.readUInt16BE(map + 16 + (2 * n + i) * 2), at = map + 16 + (3 * n + i) * 2, range = cmap.readUInt16BE(at)
      if (range === 0) return (code + delta) & 0xffff
      const g = cmap.readUInt16BE(at + range + (code - start) * 2)
      return g ? (g + delta) & 0xffff : 0
    }
    return 0
  }

  /** The outline as closed loops of short straight pieces: x0, y0, x1, y1, ... */
  const outline = (id: number): number[] => {
    const at = (i: number): number => (long ? loca.readUInt32BE(i * 4) : loca.readUInt16BE(i * 2) * 2)
    if (at(id) === at(id + 1)) return []
    const g = glyf.subarray(at(id), at(id + 1))
    const loops = g.readInt16BE(0)
    if (loops < 0) {
      // A glyph made of others, moved into place.
      const out: number[] = []
      for (let o = 10, more = true; more; ) {
        const flags = g.readUInt16BE(o), part = outline(g.readUInt16BE(o + 2))
        const words = flags & 1
        const dx = words ? g.readInt16BE(o + 4) : g.readInt8(o + 4), dy = words ? g.readInt16BE(o + 6) : g.readInt8(o + 5)
        o += words ? 8 : 6
        if (flags & (8 | 64 | 128)) throw new Error('a scaled glyph part: not in this font until now')
        out.push(...part.map((v, i) => v + (i % 2 ? dy : dx)))
        more = Boolean(flags & 32)
      }
      return out
    }
    const ends = Array.from({ length: loops }, (_, i) => g.readUInt16BE(10 + i * 2))
    let o = 10 + loops * 2
    o += 2 + g.readUInt16BE(o)
    const n = ends.at(-1)! + 1
    const flags: number[] = []
    while (flags.length < n) {
      const f = g[o++]!
      flags.push(f)
      if (f & 8) for (let r = g[o++]!; r > 0; r--) flags.push(f)
    }
    const axis = (short: number, same: number): number[] => {
      let v = 0
      return flags.map((f) => {
        if (f & short) v += f & same ? g[o++]! : -g[o++]!
        else if (!(f & same)) {
          v += g.readInt16BE(o)
          o += 2
        }
        return v
      })
    }
    const X = axis(2, 16), Y = axis(4, 32)
    const out: number[] = []
    let from = 0
    for (const end of ends) {
      const pts: { x: number; y: number; on: boolean }[] = []
      for (let i = from; i <= end; i++) {
        const p = { x: X[i]!, y: Y[i]!, on: Boolean(flags[i]! & 1) }
        const last = pts.at(-1)
        if (last && !last.on && !p.on) pts.push({ x: (last.x + p.x) / 2, y: (last.y + p.y) / 2, on: true })
        pts.push(p)
      }
      if (!pts[0]!.on) pts.unshift(pts.at(-1)!.on ? pts.at(-1)! : { x: (pts[0]!.x + pts.at(-1)!.x) / 2, y: (pts[0]!.y + pts.at(-1)!.y) / 2, on: true })
      const m = pts.length
      for (let i = 0; i < m; i++) {
        const a = pts[i]!, b = pts[(i + 1) % m]!, c = pts[(i + 2) % m]!
        if (!a.on) continue
        if (b.on) out.push(a.x, a.y, b.x, b.y)
        else {
          let px = a.x, py = a.y
          for (let k = 1; k <= 8; k++) {
            const u = k / 8, v = 1 - u
            const x = v * v * a.x + 2 * u * v * b.x + u * u * c.x, y = v * v * a.y + 2 * u * v * b.y + u * u * c.y
            out.push(px, py, x, y)
            px = x
            py = y
          }
        }
      }
      from = end + 1
    }
    return out
  }

  return (ch) => {
    const id = glyphOf(ch.codePointAt(0)!)
    if (!id) throw new Error(`the font has no "${ch}"`)
    const s = outline(id).map((v) => v / em)
    const w = hmtx.readUInt16BE(Math.min(id, wide - 1) * 4) / em
    return {
      w,
      d: (x, y) => {
        let best = 1e9, wind = 0
        for (let i = 0; i < s.length; i += 4) {
          const ax = s[i]!, ay = s[i + 1]!, bx = s[i + 2]!, by = s[i + 3]!
          const ex = bx - ax, ey = by - ay, px = x - ax, py = y - ay
          const h = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1e-12)))
          const dx = px - ex * h, dy = py - ey * h
          best = Math.min(best, dx * dx + dy * dy)
          const side = ex * py - ey * px
          if (ay <= y ? by > y && side > 0 : by <= y && side < 0) wind += ay <= y ? 1 : -1
        }
        return wind ? -Math.sqrt(best) : Math.sqrt(best)
      },
    }
  }
}
