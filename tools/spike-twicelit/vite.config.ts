import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'

const at = (page: string): string => fileURLToPath(new URL(page, import.meta.url))

/** Two pages: the game, and everything it draws side by side. */
export default defineConfig({
    build: { rolldownOptions: { input: { game: at('index.html'), art: at('art.html') } } },
})
