import { renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

import { newsForThePage } from './tools/changelog.ts'

/** Puts the script and the style into the page, so that the whole game is one file. */
function oneFile(): Plugin {
    let out = ''
    return {
        name: 'one-file',
        enforce: 'post',
        configResolved(config) {
            out = join(config.root, config.build.outDir)
        },
        transformIndexHtml: {
            order: 'post',
            handler(html, { bundle }) {
                const text = (name: string): string => {
                    const file = bundle?.[name]
                    if (file === undefined) {
                        throw new Error(`the build has no ${name}`)
                    }
                    return file.type === 'chunk' ? file.code : String(file.source)
                }
                return (
                    html
                        // One file has no icon beside it.
                        .replaceAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/gu, '')
                        .replace(
                            /<link rel="stylesheet"[^>]*href="\/([^"]+)">/u,
                            (_, name: string) => `<style>${text(name)}</style>`,
                        )
                        .replace(/<script type="module"[^>]*src="\/([^"]+)"><\/script>/u, '')
                        .replace('</body>', () => {
                            const name = Object.keys(bundle ?? {}).find((key) => key.endsWith('.js')) ?? ''
                            return `<script type="module">${text(name).replaceAll('</script', String.raw`<\/script`)}</script></body>`
                        })
                )
            },
        },
        closeBundle() {
            // The name that a person sees when the file arrives.
            renameSync(join(out, 'index.html'), join(out, 'ranch.html'))
            // The page holds a copy of everything here.
            rmSync(join(out, 'assets'), { recursive: true, force: true })
        },
    }
}

/** The ranch as one self-contained page, `dist-ranch/ranch.html`, to send or to open from disk. The site has its own build. */
export default defineConfig({
    resolve: { tsconfigPaths: true },
    define: newsForThePage(),
    publicDir: false,
    plugins: [oneFile()],
    build: {
        outDir: 'dist-ranch',
        assetsInlineLimit: 1_000_000,
        modulePreload: false,
        rolldownOptions: { input: 'index.html' },
    },
})
