import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

// Mirrors the `paths` block in tsconfig.json. Keep the two in sync.
const alias = (dir: string) => fileURLToPath(new URL(`./src/${dir}/`, import.meta.url))

export default defineConfig({
    resolve: {
        alias: {
            '@sim/': alias('sim'),
            '@content/': alias('content'),
            '@portal/': alias('portal'),
            '@policies/': alias('policies'),
            '@harness/': alias('harness'),
            '@stage/': alias('stage'),
        },
    },
    test: {
        include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
        environment: 'node',
    },
})
