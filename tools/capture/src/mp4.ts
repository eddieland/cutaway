/**
 * A minimal MP4 writer for one H.264 video track: the smallest file a browser's `<video>` will play, with the index
 * (`moov`) before the data so playback can start before the download ends. The browser's own encoder
 * (WebCodecs, in `clips.ts`) makes the samples; this only boxes them. Nothing here is specific to Cutaway, and
 * nothing is written that a clip does not need: no audio, no edit list, one chunk.
 *
 * Box layout (ISO/IEC 14496-12 and -15):
 *   ftyp
 *   moov > mvhd, trak > tkhd, mdia > mdhd, hdlr, minf > vmhd, dinf > dref, stbl > stsd > avc1 > avcC,
 *                                                       stts, stss, stsc, stsz, stco
 *   mdat
 */

export interface Mp4Sample {
    /** One encoded frame in AVC format: NAL units with 4-byte length prefixes. */
    readonly data: Uint8Array
    readonly keyFrame: boolean
}

export interface Mp4Track {
    readonly widthPx: number
    readonly heightPx: number
    readonly fps: number
    /** The AVCDecoderConfigurationRecord: WebCodecs' `decoderConfig.description`. */
    readonly avcC: Uint8Array
    readonly samples: readonly Mp4Sample[]
}

/** Ticks a second in the track's own clock: divisible by 24, 25, 30 and 60. */
const TIMESCALE = 15_000
const MOVIE_TIMESCALE = 1000

/** Box names and the handler's name are plain ASCII. */
function ascii(text: string): number[] {
    return Array.from({ length: text.length }, (_, i) => text.codePointAt(i) ?? 0)
}

function zeros(length: number): number[] {
    return Array.from({ length }, () => 0)
}

function u16(n: number): number[] {
    return [(n >>> 8) & 0xff, n & 0xff]
}

function u32(n: number): number[] {
    return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
}

function box(type: string, ...parts: readonly (readonly number[] | Uint8Array)[]): Uint8Array {
    let size = 8
    for (const part of parts) {
        size += part.length
    }
    const out = new Uint8Array(size)
    out.set([...u32(size), ...ascii(type)])
    let at = 8
    for (const part of parts) {
        out.set(part, at)
        at += part.length
    }
    return out
}

/** A full box: a box whose content starts with a version byte and three bytes of flags. */
function fullBox(type: string, version: number, flags: number, ...parts: readonly (readonly number[] | Uint8Array)[]) {
    return box(type, [version, (flags >>> 16) & 0xff, (flags >>> 8) & 0xff, flags & 0xff], ...parts)
}

const UNITY_MATRIX = [
    ...u32(0x0001_0000),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...u32(0x0001_0000),
    ...u32(0),
    ...u32(0),
    ...u32(0),
    ...u32(0x4000_0000),
]

function sampleTable(track: Mp4Track, mdatDataOffset: number): Uint8Array {
    const n = track.samples.length
    const frameTicks = Math.round(TIMESCALE / track.fps)
    const keys: number[] = []
    const sizes: number[] = []
    for (const [i, sample] of track.samples.entries()) {
        if (sample.keyFrame) {
            keys.push(...u32(i + 1))
        }
        sizes.push(...u32(sample.data.length))
    }
    const compressor = zeros(32)
    const avc1 = box(
        'avc1',
        [0, 0, 0, 0, 0, 0],
        u16(1),
        zeros(16),
        u16(track.widthPx),
        u16(track.heightPx),
        u32(0x0048_0000),
        u32(0x0048_0000),
        u32(0),
        u16(1),
        compressor,
        u16(0x0018),
        u16(0xffff),
        box('avcC', track.avcC),
    )
    return box(
        'stbl',
        fullBox('stsd', 0, 0, u32(1), avc1),
        fullBox('stts', 0, 0, u32(1), u32(n), u32(frameTicks)),
        fullBox('stss', 0, 0, u32(keys.length / 4), keys),
        fullBox('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)),
        fullBox('stsz', 0, 0, u32(0), u32(n), sizes),
        fullBox('stco', 0, 0, u32(1), u32(mdatDataOffset)),
    )
}

function movie(track: Mp4Track, mdatDataOffset: number): Uint8Array {
    const n = track.samples.length
    const trackTicks = n * Math.round(TIMESCALE / track.fps)
    const movieTicks = Math.round((trackTicks / TIMESCALE) * MOVIE_TIMESCALE)
    const mvhd = fullBox(
        'mvhd',
        0,
        0,
        u32(0),
        u32(0),
        u32(MOVIE_TIMESCALE),
        u32(movieTicks),
        u32(0x0001_0000),
        u16(0x0100),
        zeros(10),
        UNITY_MATRIX,
        zeros(24),
        u32(2),
    )
    const tkhd = fullBox(
        'tkhd',
        0,
        3,
        u32(0),
        u32(0),
        u32(1),
        u32(0),
        u32(movieTicks),
        zeros(8),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        UNITY_MATRIX,
        u32(track.widthPx << 16),
        u32(track.heightPx << 16),
    )
    // Language "und", packed as three 5-bit letters.
    const mdhd = fullBox('mdhd', 0, 0, u32(0), u32(0), u32(TIMESCALE), u32(trackTicks), u16(0x55c4), u16(0))
    const hdlr = fullBox('hdlr', 0, 0, u32(0), ascii('vide'), zeros(12), ascii('Video\0'))
    const vmhd = fullBox('vmhd', 0, 1, zeros(8))
    const dinf = box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1)))
    const minf = box('minf', vmhd, dinf, sampleTable(track, mdatDataOffset))
    return box('moov', mvhd, box('trak', tkhd, box('mdia', mdhd, hdlr, minf)))
}

/** The whole file. */
export function writeMp4(track: Mp4Track): Uint8Array {
    const ftyp = box('ftyp', ascii('isom'), u32(0x200), ascii('isom'), ascii('iso2'), ascii('avc1'), ascii('mp41'))
    // The index's size does not depend on the offset written into it, so measure it once with any offset.
    const moovBytes = movie(track, 0).length
    const mdatDataOffset = ftyp.length + moovBytes + 8
    const moov = movie(track, mdatDataOffset)
    let dataBytes = 0
    for (const sample of track.samples) {
        dataBytes += sample.data.length
    }
    const out = new Uint8Array(mdatDataOffset + dataBytes)
    out.set(ftyp, 0)
    out.set(moov, ftyp.length)
    out.set([...u32(8 + dataBytes), ...ascii('mdat')], ftyp.length + moov.length)
    let at = mdatDataOffset
    for (const sample of track.samples) {
        out.set(sample.data, at)
        at += sample.data.length
    }
    return out
}
