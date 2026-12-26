import { appendFile, mkdir, readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'
import type { Plugin, UserConfig } from 'vite'

import { hasPhoneMeasurement, pendingSpikes } from '../../packages/core/src/device-pass.ts'
import { CATALOG, WINGS } from '../../packages/kit/src/catalog.ts'

/** The public address: the one index.html's canonical link and robots.txt name. */
const SITE_URL = 'https://cutaway.eddie.land/'
const reportDir = fileURLToPath(new URL('../../.lab/', import.meta.url))

/** Dev only. Phones POST console output and perf reports here; agents read them from .lab/. */
function deviceBridge(): Plugin {
    return {
        name: 'cutaway-device-bridge',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use('/__lab/report', (req, res) => {
                const chunks: Buffer[] = []
                req.on('data', (chunk: Buffer) => {
                    chunks.push(chunk)
                })
                req.on('end', () => {
                    const line = Buffer.concat(chunks).toString('utf8').replaceAll('\n', ' ')
                    void mkdir(reportDir, { recursive: true })
                        .then(() => appendFile(`${reportDir}device.ndjson`, `${line}\n`))
                        .then(() => res.writeHead(204).end())
                })
            })
        },
    }
}

/**
 * Vercel builds only (Vercel sets VERCEL=1). Web Analytics is a script Vercel serves from the deployment
 * itself, so a build made anywhere else would ask for a file that is not there and log a 404 (decision D33).
 */
function vercelAnalytics(): Plugin {
    return {
        name: 'cutaway-vercel-analytics',
        apply: () => process.env['VERCEL'] === '1',
        transformIndexHtml: {
            // After Vite's own pass, which would warn that a classic script cannot be bundled.
            order: 'post',
            handler: (_html, ctx) =>
                ctx.path.endsWith('/index.html')
                    ? [{ tag: 'script', attrs: { defer: true, src: '/_vercel/insights/script.js' }, injectTo: 'head' }]
                    : [],
        },
    }
}

/**
 * Build only. `sitemap.xml`, which robots.txt points at: the gallery, every exhibit that is built and every written
 * piece. Each is one address with one query, the same one the page gives as its canonical link.
 */
function sitemap(): Plugin {
    return {
        name: 'cutaway-sitemap',
        apply: 'build',
        async generateBundle() {
            // An exhibit that is built has a folder; a wing with a piece has a Markdown file.
            const built = new Set(await readdir(new URL('../../exhibits/', import.meta.url)))
            const pieces = new Set(await readdir(new URL('./src/pieces/', import.meta.url)))
            const pages = [
                '',
                ...CATALOG.filter((meta) => built.has(meta.id)).map((meta) => `?x=${meta.id}`),
                ...WINGS.filter((wing) => pieces.has(`${wing.id}.md`)).map((wing) => `?read=${wing.id}`),
            ]
            const urls = pages.map((page) => `    <url><loc>${SITE_URL}${page}</loc></url>`)
            this.emitFile({
                type: 'asset',
                fileName: 'sitemap.xml',
                source:
                    '<?xml version="1.0" encoding="UTF-8"?>\n' +
                    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
                    `${urls.join('\n')}\n</urlset>\n`,
            })
        },
    }
}

/**
 * What still waits for a phone, read from the repository when the build or the dev server starts: the exhibits whose
 * NOTES.md has no row from a device pass, and the spikes the roadmap has not ticked. `/?pass&pending=1` runs these
 * and nothing else (docs/TOOLING.md, "The device pass").
 */
async function pendingPhoneJobs(): Promise<{ exhibits: string[]; spikes: string[] }> {
    const exhibitsUrl = new URL('../../exhibits/', import.meta.url)
    const exhibits: string[] = []
    for (const id of (await readdir(exhibitsUrl)).toSorted()) {
        // oxlint-disable-next-line no-await-in-loop -- a few dozen small files, once
        const notes = await readFile(new URL(`${id}/NOTES.md`, exhibitsUrl), 'utf8').catch(() => null)
        if (notes !== null && !hasPhoneMeasurement(notes)) {
            exhibits.push(id)
        }
    }
    const roadmap = await readFile(new URL('../../docs/ROADMAP.md', import.meta.url), 'utf8')
    return { exhibits, spikes: pendingSpikes(roadmap) }
}

export default defineConfig(async (): Promise<UserConfig> => ({
    base: './',
    define: { CUTAWAY_PENDING: JSON.stringify(await pendingPhoneJobs()) },
    plugins: [deviceBridge(), vercelAnalytics(), sitemap()],
    build: {
        target: 'es2023',
        sourcemap: true,
        // The lab, Brasswake, the S3 spike's measuring page (decision D20) and the SR1 spike's (Track R).
        rolldownOptions: {
            input: {
                oldWorld: fileURLToPath(new URL('./old-world.html', import.meta.url)),
                menus: fileURLToPath(new URL('./menus.html', import.meta.url)),
                menuParts: fileURLToPath(new URL('./menu-parts.html', import.meta.url)),
                island: fileURLToPath(new URL('./island.html', import.meta.url)),
                skills: fileURLToPath(new URL('./skills.html', import.meta.url)),
                bag: fileURLToPath(new URL('./bag.html', import.meta.url)),
                combat: fileURLToPath(new URL('./combat.html', import.meta.url)),
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                spike: fileURLToPath(new URL('./spike-s3.html', import.meta.url)),
                spikeSr1: fileURLToPath(new URL('./spike-sr1.html', import.meta.url)),
            },
        },
    },
    worker: { format: 'es' },
    server: {
        host: true,
        allowedHosts: ['.ts.net', '.trycloudflare.com'],
    },
}))
