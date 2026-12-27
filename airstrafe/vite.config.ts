import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'

import { changelog } from './tools/changelog.ts'

const config = defineConfig({
    root: fileURLToPath(new URL('.', import.meta.url)),
    base: './',
    plugins: [changelog(import.meta.dirname)],
    build: { target: 'es2023' },
})

// oxlint-disable-next-line import/no-default-export -- how Vite finds its config
export default config
