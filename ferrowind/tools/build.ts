// The single-file build: bundles src/game/main.ts (three included) with esbuild, then inlines the script and every
// stylesheet into the src/game/index.html shell and writes dist/ferrowind.html. That one file is the whole game: it
// opens from file:// and makes no network request of any kind.
//
//   node tools/build.ts            minified production build
//   node tools/build.ts --dev      not minified, inline source map (readable stacks in the on-page error overlay)
//   node tools/build.ts --serve    rebuild on change, serve on http://localhost:5173, reload the page after a build
//
// --dev and --serve combine. --entry, --out and --port override the defaults (tools and smoke tests use them).
// Node runs this file directly, so it is erasable TypeScript only.

import * as fs from 'node:fs'
import * as http from 'node:http'
import * as path from 'node:path'
import { parseArgs } from 'node:util'
import * as vm from 'node:vm'
import { gzipSync } from 'node:zlib'

import * as esbuild from 'esbuild'

import { readChanges } from './changelog.ts'

type Options = {
    dev: boolean
    serve: boolean
    entry: string
    out: string
    port: number
}

const ROOT = path.resolve(import.meta.dirname, '..')
const SHELL = path.join(ROOT, 'src/game/index.html')

// Where the shell takes the bundle's stylesheet and script. The CSS slot comes first (it sits in the head).
const CSS_SLOT = '<!-- build:css -->'
const JS_SLOT = '<!-- build:js -->'

// Only the dev server's responses carry this; the file on disk never does, so dist/ferrowind.html stays shippable.
const RELOAD_SNIPPET = '<script>new EventSource("/__reload").onmessage=function(){location.reload()}</script>'

function readOptions(): Options {
    const { values } = parseArgs({
        options: {
            dev: { type: 'boolean', default: false },
            serve: { type: 'boolean', default: false },
            entry: { type: 'string' },
            out: { type: 'string' },
            port: { type: 'string', default: '5173' },
        },
    })
    const port = Number(values.port)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`--port: not a port: ${values.port}`)
    return {
        dev: values.dev,
        serve: values.serve,
        entry: values.entry === undefined ? path.join(ROOT, 'src/game/main.ts') : path.resolve(values.entry),
        out: values.out === undefined ? path.join(ROOT, 'dist/ferrowind.html') : path.resolve(values.out),
        port,
    }
}

function esbuildOptions(o: Options): esbuild.BuildOptions {
    return {
        absWorkingDir: ROOT,
        entryPoints: [o.entry],
        bundle: true,
        format: 'iife',
        platform: 'browser',
        target: 'es2022',
        minify: !o.dev,
        sourcemap: o.dev ? 'inline' : false,
        // The page declares UTF-8, so non-ASCII text ships as itself and not as longer \u escapes.
        charset: 'utf8',
        // What changed for a player, for the shift log in the menu.
        define: { __SHIFT_LOG__: JSON.stringify(readChanges(ROOT)) },
        // Nothing is written by esbuild: the outputs are inlined below. outdir only names them (main.js, main.css).
        write: false,
        outdir: path.dirname(o.out),
        logLevel: 'warning',
    }
}

// The HTML parser, not the JavaScript one, decides where an inline script ends: the first "</script" closes it, and
// "<!--" followed by "<script" opens a state in which the real closing tag is swallowed. Both sequences are rewritten
// to escapes that mean the same thing inside a string, a template or a regular expression. With "<!--" gone, a bare
// "<script" in the bundle is harmless.
function escapeInlineScript(js: string): string {
    const escaped = js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--')
    if (escaped !== js) {
        // An escape is only right inside a literal. esbuild never prints these sequences as code (it writes
        // `a < /script/` and `a < !--b`), but if that ever changes the build must fail here, not in the browser.
        try {
            new vm.Script(escaped, { filename: 'bundle.js' })
        } catch (err) {
            throw new Error(`build: escaping the bundle for inlining broke its syntax: ${String(err)}`, { cause: err })
        }
    }
    return escaped
}

function escapeInlineStyle(css: string): string {
    return css.replace(/<\/(style)/gi, '<\\/$1')
}

// One file with no network request means every URL in the shell and the stylesheets is data: or a fragment. This
// catches a stray web font, CDN link or relative asset at build time instead of as a silent 404 on someone's desktop.
function checkSelfContained(text: string, where: string): void {
    const offenders: string[] = []
    for (const m of text.matchAll(/\b(?:src|href|srcset|poster|action)\s*=\s*["']?([^"'\s>]*)/gi)) {
        if (!/^(?:data:|#|$)/i.test(m[1])) offenders.push(m[0])
    }
    for (const m of text.matchAll(/\burl\(\s*["']?([^"')\s]*)/gi)) {
        if (!/^(?:data:|#)/i.test(m[1])) offenders.push(m[0])
    }
    for (const m of text.matchAll(/@import\b[^;]*/gi)) offenders.push(m[0])
    if (offenders.length > 0) {
        throw new Error(`build: ${where} refers to files outside the single HTML file:\n  ${offenders.join('\n  ')}`)
    }
}

function assemble(shell: string, js: string, css: string): string {
    const cssAt = shell.indexOf(CSS_SLOT)
    const jsAt = shell.indexOf(JS_SLOT)
    if (cssAt < 0 || jsAt < cssAt) {
        throw new Error(`build: ${SHELL} must contain ${CSS_SLOT} and then ${JS_SLOT}`)
    }
    checkSelfContained(shell, 'src/game/index.html')
    checkSelfContained(css, 'a bundled stylesheet')
    const style = css === '' ? '' : `<style>${escapeInlineStyle(css)}</style>`
    const script = `<script>${escapeInlineScript(js)}</script>`
    // Spliced by position, never with String.replace: minified code is full of `$&` and `$1`, which replace() would
    // expand inside the replacement text.
    return (
        shell.slice(0, cssAt) +
        style +
        shell.slice(cssAt + CSS_SLOT.length, jsAt) +
        script +
        shell.slice(jsAt + JS_SLOT.length)
    )
}

function formatBytes(n: number): string {
    return n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KiB` : `${(n / (1024 * 1024)).toFixed(2)} MiB`
}

/** Inlines a finished bundle into the shell, writes the file, prints its size, and returns the HTML. */
function writeHtml(o: Options, result: esbuild.BuildResult, startedMs: number): string {
    let js = ''
    let css = ''
    for (const file of result.outputFiles ?? []) {
        if (file.path.endsWith('.js')) js += file.text
        else if (file.path.endsWith('.css')) css += file.text
        else throw new Error(`build: unexpected output ${file.path}: only script and CSS can be inlined`)
    }
    if (js === '') throw new Error('build: the bundle is empty')

    const html = assemble(fs.readFileSync(SHELL, 'utf8'), js, css)
    fs.mkdirSync(path.dirname(o.out), { recursive: true })
    fs.writeFileSync(o.out, html)

    const sizeBytes = Buffer.byteLength(html)
    const gzipBytes = gzipSync(html).length
    const tookMs = Math.round(performance.now() - startedMs)
    console.log(
        `${path.relative(process.cwd(), o.out)}  ${sizeBytes.toLocaleString('en-US')} bytes ` +
            `(${formatBytes(sizeBytes)}, ${formatBytes(gzipBytes)} gzip)  ${o.dev ? 'dev' : 'minified'}  ${tookMs} ms`,
    )
    return html
}

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function statusPage(title: string, detail: string): string {
    const color = 'background:#07090c;color:#ffd9d1;font:13px/1.5 ui-monospace,Consolas,Menlo,monospace;padding:24px'
    return (
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FERROWIND: ${escapeHtml(title)}</title>` +
        `</head><body style="${color}"><h1 style="font-size:15px;color:#ff8f78">${escapeHtml(title)}</h1>` +
        `<pre style="white-space:pre-wrap">${escapeHtml(detail)}</pre></body></html>`
    )
}

function withReload(html: string): string {
    // The last </body> is the shell's own: any earlier one would be text inside the bundle.
    const at = html.lastIndexOf('</body>')
    return at < 0 ? html + RELOAD_SNIPPET : html.slice(0, at) + RELOAD_SNIPPET + html.slice(at)
}

async function buildOnce(o: Options): Promise<void> {
    const startedMs = performance.now()
    const result = await esbuild.build(esbuildOptions(o))
    writeHtml(o, result, startedMs)
}

async function serve(o: Options): Promise<void> {
    let page = withReload(statusPage('Building', 'The first build is still running.'))
    const listeners = new Set<http.ServerResponse>()
    let startedMs = 0

    const publish: esbuild.Plugin = {
        name: 'ferrowind-single-file',
        setup(build) {
            build.onStart(() => {
                startedMs = performance.now()
            })
            build.onEnd(async (result) => {
                // A failed build replaces the page with its errors and keeps watching, so the fix reloads by itself.
                if (result.errors.length > 0) {
                    const lines = await esbuild.formatMessages(result.errors, { kind: 'error', color: false })
                    page = withReload(statusPage('Build failed', lines.join('\n')))
                } else {
                    try {
                        page = withReload(writeHtml(o, result, startedMs))
                    } catch (err) {
                        console.error(String(err))
                        page = withReload(statusPage('Build failed', String(err)))
                    }
                }
                for (const res of listeners) res.write('data: reload\n\n')
            })
        },
    }

    const ctx = await esbuild.context({ ...esbuildOptions(o), plugins: [publish] })
    await ctx.watch()
    // The shell is not an esbuild input, so its edits are watched here. Polling survives editors that save by rename.
    // A failed rebuild has already been reported by onEnd.
    fs.watchFile(SHELL, { interval: 250 }, () => void ctx.rebuild().catch(() => {}))

    const pagePaths = new Set(['/', '/index.html', `/${path.basename(o.out)}`])
    const handle = (req: http.IncomingMessage, res: http.ServerResponse): void => {
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
        if (pathname === '/__reload') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-store',
                Connection: 'keep-alive',
            })
            res.write(': connected\n\n')
            listeners.add(res)
            req.on('close', () => listeners.delete(res))
        } else if (pagePaths.has(pathname)) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
            res.end(page)
        } else {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
            res.end('Not found: the build is one file, served at /\n')
        }
    }

    // Loopback only, on both families: "localhost" is ::1 for some clients and 127.0.0.1 for others.
    for (const host of ['127.0.0.1', '::1']) {
        const server = http.createServer(handle)
        server.on('error', (err: NodeJS.ErrnoException) => {
            if (err.code === 'EADDRINUSE') {
                console.error(`build: port ${o.port} is in use (${host}). Stop the other server or pass --port.`)
                process.exit(1)
            }
            // A machine without IPv6 cannot bind ::1; the IPv4 listener is enough there.
            if (host === '127.0.0.1') throw err
        })
        server.listen(o.port, host, () => {
            if (host !== '127.0.0.1') return
            console.log(`serving http://localhost:${o.port}  (watching ${path.relative(process.cwd(), o.entry)})`)
        })
    }
}

try {
    const options = readOptions()
    if (options.serve) await serve(options)
    else await buildOnce(options)
} catch (err) {
    // esbuild has already printed its own diagnostics; anything else is one of the messages thrown above.
    if (!(err instanceof Error && 'errors' in err)) console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
}
