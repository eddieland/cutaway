import assert from 'node:assert/strict'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

// Demonstrate a source handoff without changing any of the other repositories.
const out = 'dist/portable'
await mkdir(out, { recursive: true })
for (const file of ['loop', 'audio', 'input', 'score', 'quality']) {
    // oxlint-disable-next-line no-await-in-loop -- write the explicit inventory in order.
    const source = await readFile(`kit/${file}.ts`, 'utf8')
    const local = source.replace("from '@cutaway/core'", "from './clock.ts'")
    assert.doesNotMatch(local, /from ['"](?!\.\/)/u)
    // oxlint-disable-next-line no-await-in-loop -- only write a file after its import check.
    await writeFile(`${out}/${file}.ts`, local)
}
await copyFile('../../packages/core/src/clock.ts', `${out}/clock.ts`)
await copyFile('../../LICENSE', `${out}/LICENSE`)
await writeFile(
    `${out}/tsconfig.json`,
    JSON.stringify(
        {
            compilerOptions: {
                strict: true,
                noUncheckedIndexedAccess: true,
                allowImportingTsExtensions: true,
                target: 'es2023',
                module: 'preserve',
                lib: ['es2023', 'dom'],
                types: [],
                noEmit: true,
            },
            include: ['./*.ts'],
        },
        null,
        2,
    ),
)
