/**
 * Draws the two pictures the page's head names: the card a link preview shows (`og.jpg`, 1200 by 630, the size
 * every large preview crops least) and the icon iOS puts on a home screen (`apple-touch-icon.png`, 180 square,
 * because iOS takes no SVG). Both go to apps/lab/public/ and are committed, like the thumbnails.
 *
 *   npm run og
 *
 * The card is E02's gallery thumbnail under the gallery's own pitch, so refresh that thumbnail first if the scene
 * has changed (`npm run capture -- --thumbs`). The fonts are whatever the machine has; look at the result.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const publicDir = fileURLToPath(new URL('../../../apps/lab/public/', import.meta.url))
const thumb = await readFile(`${publicDir}thumbs/02-frozen-frustum.jpg`)

/** The mark in index.html's favicon. */
function mark(sizePx: number, cornerPx: number): string {
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${sizePx}" height="${sizePx}">` +
        `<rect width="32" height="32" rx="${cornerPx}" fill="#0b0e14"/>` +
        '<path d="M6 24 16 7l10 17z" fill="none" stroke="#ffe9a8" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle cx="16" cy="19" r="3" fill="#3ddc84"/></svg>'
    )
}

const CARD = `<!doctype html>
<style>
    body { margin: 0; width: 1200px; height: 630px; background: #0b0e14; color: #f2f5fa; overflow: hidden;
        font-family: Inter, system-ui, sans-serif; }
    img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .shade { position: absolute; inset: 0;
        background: linear-gradient(to top, #0b0e14 0%, #0b0e14f2 30%, #0b0e1499 52%, #0b0e1400 78%); }
    .words { position: absolute; left: 64px; right: 64px; bottom: 56px; }
    .name { display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 600; color: #ffe9a8; }
    h1 { margin: 18px 0 0; font-size: 62px; line-height: 1.08; font-weight: 700; letter-spacing: -0.02em; }
    p { margin: 18px 0 0; font-size: 28px; color: #b6c0d2; }
</style>
<img src="data:image/jpeg;base64,${thumb.toString('base64')}" />
<div class="shade"></div>
<div class="words">
    <div class="name">${mark(48, 7)} Cutaway</div>
    <h1>Rendering techniques that show their own insides.</h1>
    <p>Small WebGPU exhibits, each with the switch that turns it off.</p>
</div>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await page.setContent(CARD)
await page.screenshot({ path: `${publicDir}og.jpg`, type: 'jpeg', quality: 86 })
// Square corners: iOS rounds the icon itself, and shows black wherever the picture is transparent.
await page.setViewportSize({ width: 180, height: 180 })
await page.setContent(`<body style="margin:0">${mark(180, 0)}`)
await page.screenshot({ path: `${publicDir}apple-touch-icon.png`, type: 'png' })
await browser.close()
console.log('wrote og.jpg and apple-touch-icon.png to apps/lab/public/')
