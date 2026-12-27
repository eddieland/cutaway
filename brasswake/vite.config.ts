import { readdirSync } from 'node:fs'

import { defineConfig } from 'vite'

const trials = readdirSync('workshop')
    .filter((name) => name.endsWith('.html'))
    .map((name) => `workshop/${name}`)

export default defineConfig({
    appType: 'mpa',
    build: {
        target: 'es2023',
        rolldownOptions: { input: ['index.html', 'island.html', 'workshop.html', ...trials] },
    },
    worker: { format: 'es' },
})
