import type { Page } from 'playwright'

/** From Cutaway capture. Read the composited pixels, including when the GL buffer was discarded. */
export function contrast(page: Page, png: Buffer): Promise<number> {
    return page.evaluate(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const context = document.createElement('canvas').getContext('2d')
        if (!context) {
            throw new Error('2d unavailable')
        }
        context.drawImage(image, 0, 0, 32, 32)
        const pixels = context.getImageData(0, 0, 32, 32).data
        let low = 255
        let high = 0
        for (let i = 0; i < pixels.length; i += 4) {
            const light = ((pixels[i] ?? 0) + 2 * (pixels[i + 1] ?? 0) + (pixels[i + 2] ?? 0)) / 4
            low = Math.min(low, light)
            high = Math.max(high, light)
        }
        return high - low
    }, png.toString('base64'))
}
