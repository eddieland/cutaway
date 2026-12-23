import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'

/** three comes from the repository's own node_modules, two folders up. */
const config = defineConfig({
    root: fileURLToPath(new URL('.', import.meta.url)),
    base: './',
    build: { target: 'es2023' },
    server: { fs: { allow: ['../..'] } },
})

// oxlint-disable-next-line import/no-default-export -- how Vite finds its config
export default config
