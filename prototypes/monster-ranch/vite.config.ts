import { readFileSync } from 'node:fs'

import { defineConfig, type Plugin } from 'vite'

/** Folds the built script and stylesheet into index.html, so that the game is one file that opens from anywhere. */
function singleFile(): Plugin {
    return {
        name: 'single-file',
        enforce: 'post',
        generateBundle(_options, bundle) {
            const html = bundle['index.html']
            if (html?.type !== 'asset') {
                return
            }
            let page = String(html.source)
            for (const [name, item] of Object.entries(bundle)) {
                if (item.type === 'chunk') {
                    const code = item.code.replaceAll('</script', String.raw`<\/script`)
                    page = page.replace(/<script type="module"[^>]*><\/script>/, '')
                    page = page.replace('</body>', () => `<script type="module">${code}</script>\n</body>`)
                    delete bundle[name]
                } else if (name.endsWith('.css')) {
                    page = page.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${String(item.source)}</style>`)
                    delete bundle[name]
                }
            }
            html.source = page
        },
    }
}

export default defineConfig(({ command }) => ({
    base: './',
    plugins: command === 'build' ? [singleFile()] : [],
    define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
    server: { fs: { allow: ['../..'] } },
    build: {
        assetsInlineLimit: 1e8,
        cssCodeSplit: false,
        modulePreload: false,
        chunkSizeWarningLimit: 4000,
        rolldownOptions: { input: 'index.html', output: { codeSplitting: false } },
    },
}))
