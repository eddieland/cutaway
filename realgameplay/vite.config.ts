import { defineConfig } from 'vite'

import { changelog } from './src/changelog/plugin.ts'
import { kit } from './src/kit/bake/plugin.ts'

export default defineConfig({
  // What changed for a player, from git (src/changelog), and the art kit's shapes, sculpted by code, once, and cached
  // (src/kit/bake).
  plugins: [changelog(import.meta.dirname), kit(import.meta.dirname)],
  // Each game is its own chunk (registry.ts imports it lazily), so the launcher stays small.
  build: { target: 'es2023', sourcemap: true },
})
