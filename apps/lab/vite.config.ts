import { appendFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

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

export default defineConfig({
    base: './',
    plugins: [deviceBridge(), vercelAnalytics()],
    build: {
        target: 'es2023',
        sourcemap: true,
        // Two pages: the lab, and the S3 spike's measuring page (decision D20).
        rolldownOptions: {
            input: {
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                spike: fileURLToPath(new URL('./spike-s3.html', import.meta.url)),
            },
        },
    },
    worker: { format: 'es' },
    server: {
        host: true,
        allowedHosts: ['.ts.net', '.trycloudflare.com'],
    },
})
