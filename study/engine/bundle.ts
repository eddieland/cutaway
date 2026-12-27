import { once } from 'node:events'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

import { chromium } from 'playwright'
import { build } from 'vite'

export function browser() {
    return chromium.launch({
        ...(process.env['CHROME'] ? { executablePath: process.env['CHROME'] } : {}),
        args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    })
}

/** One independent navigation. No shared chunks or warm vendor cache between subjects. */
export async function bundle(id: string, entry: string, body: string) {
    const input = resolve('dist', `${id}-src`)
    const outDir = resolve('dist', id)
    await mkdir(input, { recursive: true })
    const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Breaker</title>
<link rel="icon" href="data:,"><body>${body}<script type="module" src="entry.js"></script></body></html>`
    await writeFile(`${input}/index.html`, html)
    await writeFile(`${input}/entry.js`, entry)
    await build({
        configFile: false,
        root: input,
        base: './',
        logLevel: 'error',
        publicDir: false,
        resolve: { dedupe: ['three'] },
        build: {
            target: 'es2023',
            outDir,
            emptyOutDir: true,
            assetsDir: '.',
            modulePreload: false,
            rolldownOptions: { output: { codeSplitting: false } },
        },
    })
    const files = new Map<string, Buffer>()
    let bytes = 0
    await Promise.all(
        (await readdir(outDir)).map(async (file) => {
            const content = gzipSync(await readFile(`${outDir}/${file}`), { level: 9 })
            bytes += content.length
            files.set(`/${file}`, content)
        }),
    )
    return { files, bytes, outDir }
}

export async function serve(files: Map<string, Buffer>) {
    const server = createServer((request, response) => {
        const path = request.url?.split('?')[0] ?? '/'
        const file = path === '/' ? '/index.html' : path
        const content = files.get(file)
        if (!content) {
            response.writeHead(404).end()
            return
        }
        const ext = extname(file)
        const type = ext === '.js' ? 'text/javascript' : ext === '.css' ? 'text/css' : 'text/html'
        response
            .writeHead(200, {
                'Content-Type': type,
                'Content-Encoding': 'gzip',
                'Content-Length': content.length,
                'Cache-Control': 'no-store',
            })
            .end(content)
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (address === null || typeof address === 'string') {
        throw new Error('No listener')
    }
    return {
        url: `http://127.0.0.1:${address.port}/`,
        close() {
            server.close()
            server.closeAllConnections()
        },
    }
}
