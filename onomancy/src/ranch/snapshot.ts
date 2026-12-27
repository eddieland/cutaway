/**
 * A print to keep: the picture as it is now, on paper, with a line under it. It is a JPEG of less than 60 kB, so a few
 * of them fit into the browser's storage.
 */
import type { Object3D, Vector3 } from 'three'

import type { Stage } from '@stage/look/stage.ts'

/** The whole print, in pixels. */
export const PRINT = { width: 600, height: 750 } as const
/** Where the picture is on the paper. */
const PHOTO = { x: 34, y: 34, width: 532, height: 556 } as const
const MOST_BYTES = 60_000
const PAPER = '#f7ecd6'
const INK = '#3b2736'
const FAINT = '#8d7368'

export interface SnapshotOptions {
    /** The large line, such as the name. */
    title: string
    /** The small line, such as the month and the age. */
    line: string
    /** What to put in the middle, in the world. The face of the hero is a good one. */
    focus: Vector3
    /** Whoever steps out of the picture. */
    hide?: Object3D | null
    /** How many meters of the world go on the paper, from top to bottom. As many as fit, without it. */
    tallM?: number
}

export interface Snapshot {
    /** `data:image/jpeg;base64,...`. It can be stored, and it can be the `src` of an image. */
    url: string
    width: number
    height: number
}

export interface Crop {
    x: number
    y: number
    width: number
    height: number
}

/**
 * The part of the page that goes on the paper: as large as fits, in the shape of the print, with the focus a little above its middle. All in the pixels of the page.
 */
export function cropOf(
    page: { width: number; height: number },
    focus: { x: number; y: number },
    mostPx = Infinity,
): Crop {
    const shape = PHOTO.width / PHOTO.height
    const height = Math.min(page.height, page.width / shape, Math.max(80, mostPx))
    const width = height * shape
    return {
        x: within(focus.x - width / 2, 0, page.width - width),
        y: within(focus.y - height * 0.44, 0, page.height - height),
        width,
        height,
    }
}

const within = (at: number, low: number, high: number): number => Math.min(Math.max(low, high), Math.max(low, at))

/** How many bytes a data URL stands for. */
export function bytesOf(url: string): number {
    const text = url.slice(url.indexOf(',') + 1)
    return Math.floor((text.length * 3) / 4) - (text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0)
}

/** The font has to be there before the shutter, because nothing may wait between the drawing and the reading. */
async function inkReady(): Promise<string> {
    try {
        await document.fonts.load('48px Caprasimo')
    } catch {
        // The next one in the list does it.
    }
    return 'Caprasimo, Georgia, serif'
}

/** Takes the picture that the player sees now. The game goes on, and nothing in it changes. */
export async function takeSnapshot(stage: Stage, options: SnapshotOptions): Promise<Snapshot> {
    const family = await inkReady()
    const print = document.createElement('canvas')
    print.width = PRINT.width
    print.height = PRINT.height
    const pen = print.getContext('2d', { alpha: false })
    if (!pen) {
        throw new Error('this browser has no 2D canvas')
    }
    drawPaper(pen)
    drawPhoto(pen, stage, options)
    drawWords(pen, family, options)
    return { url: small(print), width: PRINT.width, height: PRINT.height }
}

function drawPhoto(pen: CanvasRenderingContext2D, stage: Stage, options: SnapshotOptions): void {
    const { renderer, draw, size } = stage
    draw.camera.updateMatrixWorld()
    const at = options.focus.clone().project(draw.camera)
    const focus = { x: ((at.x + 1) / 2) * size.width, y: ((1 - at.y) / 2) * size.height }
    const meterPx =
        size.height / (2 * Math.tan((draw.camera.fov * Math.PI) / 360) * draw.camera.position.distanceTo(options.focus))
    const mostPx = options.tallM === undefined ? Infinity : options.tallM * meterPx
    const crop = cropOf(size, focus, mostPx)
    // The browser clears this canvas when the task ends. So it is drawn and read in one go.
    const { hide } = options
    const wasSeen = hide?.visible ?? false
    if (hide) {
        hide.visible = false
    }
    renderer.render(draw.scene, draw.camera)
    if (hide) {
        hide.visible = wasSeen
    }
    const canvas = renderer.domElement
    const k = canvas.width / size.width
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(
        canvas,
        crop.x * k,
        crop.y * k,
        crop.width * k,
        crop.height * k,
        PHOTO.x,
        PHOTO.y,
        PHOTO.width,
        PHOTO.height,
    )
    // Old light: a little warmth over all of it, and less light in the corners.
    pen.fillStyle = 'rgba(255, 196, 120, 0.07)'
    pen.fillRect(PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height)
    const middleX = PHOTO.x + PHOTO.width / 2
    const middleY = PHOTO.y + PHOTO.height / 2
    const corner = pen.createRadialGradient(middleX, middleY, PHOTO.width * 0.42, middleX, middleY, PHOTO.width * 0.78)
    corner.addColorStop(0, 'rgba(50, 20, 40, 0)')
    corner.addColorStop(1, 'rgba(50, 20, 40, 0.34)')
    pen.fillStyle = corner
    pen.fillRect(PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height)
    pen.strokeStyle = 'rgba(70, 40, 40, 0.35)'
    pen.lineWidth = 1.5
    pen.strokeRect(PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height)
}

function drawPaper(pen: CanvasRenderingContext2D): void {
    pen.fillStyle = PAPER
    pen.fillRect(0, 0, PRINT.width, PRINT.height)
    // It has been in a drawer.
    const old = pen.createLinearGradient(0, 0, PRINT.width, PRINT.height)
    old.addColorStop(0, 'rgba(255, 255, 255, 0.35)')
    old.addColorStop(0.6, 'rgba(240, 215, 170, 0)')
    old.addColorStop(1, 'rgba(205, 160, 105, 0.3)')
    pen.fillStyle = old
    pen.fillRect(0, 0, PRINT.width, PRINT.height)
}

function drawWords(pen: CanvasRenderingContext2D, family: string, { title, line }: SnapshotOptions): void {
    const most = PHOTO.width - 20
    pen.textAlign = 'center'
    pen.textBaseline = 'alphabetic'
    pen.save()
    // Written on a knee.
    pen.translate(PRINT.width / 2, 655)
    pen.rotate(-0.022)
    let size = 54
    pen.font = `${String(size)}px ${family}`
    size = Math.max(24, Math.min(size, (size * most) / Math.max(1, pen.measureText(title).width)))
    pen.font = `${String(size)}px ${family}`
    const wide = letters(pen, title, size)
    pen.strokeStyle = '#c4553d'
    pen.lineWidth = 3.5
    pen.lineCap = 'round'
    pen.beginPath()
    pen.moveTo(-wide * 0.46, 17)
    pen.bezierCurveTo(-wide * 0.2, 10, wide * 0.1, 23, wide * 0.47, 12)
    pen.stroke()
    pen.fillStyle = FAINT
    pen.font = `22px ${family}`
    pen.fillText(line, 0, 54, most)
    pen.restore()
}

/** One letter at a time, because a hand never puts two of them on the same line. Returns the width. */
function letters(pen: CanvasRenderingContext2D, text: string, size: number): number {
    const wide = pen.measureText(text).width
    pen.fillStyle = INK
    pen.textAlign = 'left'
    let done = ''
    for (const [i, letter] of [...text].entries()) {
        pen.save()
        pen.translate(pen.measureText(done).width - wide / 2, Math.sin(i * 2.4 + 0.6) * size * 0.035)
        pen.rotate(Math.sin(i * 1.7) * 0.045)
        pen.fillText(letter, 0, 0)
        pen.restore()
        done += letter
    }
    pen.textAlign = 'center'
    return wide
}

function small(print: HTMLCanvasElement): string {
    let url = ''
    for (const quality of [0.86, 0.78, 0.7, 0.6, 0.5, 0.4, 0.28]) {
        url = print.toDataURL('image/jpeg', quality)
        if (bytesOf(url) < MOST_BYTES) {
            break
        }
    }
    return url
}

/** The print as a file, to send or to save. It makes no request, so it works in the page as one file too. */
export function snapshotFile({ url }: Pick<Snapshot, 'url'>, name: string): File {
    const text = atob(url.slice(url.indexOf(',') + 1))
    const bytes = Uint8Array.from(text, (letter) => letter.codePointAt(0) ?? 0)
    const plain = name
        .toLowerCase()
        .replaceAll(/[^\p{L}\d]+/gu, '-')
        .replaceAll(/^-|-$/gu, '')
    return new File([bytes], `${plain || 'creature'}.jpg`, { type: 'image/jpeg' })
}

/**
 * Opens the share sheet of a phone, or saves the file where there is none. Call it from a tap. `closed` means that the
 * player shut the sheet.
 */
export async function shareSnapshot(
    snapshot: Pick<Snapshot, 'url'>,
    name: string,
): Promise<'shared' | 'saved' | 'closed'> {
    const file = snapshotFile(snapshot, name)
    const canShare = 'canShare' in navigator && navigator.canShare({ files: [file] })
    if (canShare && matchMedia('(pointer: coarse)').matches) {
        try {
            await navigator.share({ files: [file], title: name })
            return 'shared'
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                return 'closed'
            }
        }
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = file.name
    link.click()
    setTimeout(() => {
        URL.revokeObjectURL(link.href)
    }, 10_000)
    return 'saved'
}
