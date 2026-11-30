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

export default defineConfig({
    base: './',
    plugins: [deviceBridge()],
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
