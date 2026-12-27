// Bakes what is out of date, on every core, into node_modules/.cache/kit/<hash of the sources>.
// The hash covers everything a sculpt can depend on, so an old bake is never used for new code.

import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const ASSETS = ['milo', 'grumbo', 'dumpling', 'nappers', 'hands', 'words', 'guns', 'props', 'bills', 'snow', 'kitchen'] as const

/** `one.ts`, which bakes, and every file of ours it runs, however far down the imports. */
export function sources(kit: string): string[] {
  const files = new Set([join(kit, 'bake', 'one.ts')])
  // A set hands out what is added to it on the way.
  for (const f of files) {
    for (const [, from] of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s(?!type\b)[^'"]*['"](\.[^'"]+)['"]/gm)) files.add(join(dirname(f), from!))
  }
  return [...files]
}

/** The folder with a `<asset>.bin` for each asset, baked now if it was not there. */
export async function bake(root: string, say: (line: string) => void = () => {}): Promise<string> {
  const kit = join(root, 'src', 'kit')
  const hash = createHash('sha256')
  for (const f of sources(kit)) hash.update(readFileSync(f))
  hash.update(readFileSync(join(root, 'pnpm-lock.yaml')))
  const out = join(root, 'node_modules', '.cache', 'kit', hash.digest('hex').slice(0, 16))
  mkdirSync(out, { recursive: true })
  const todo = ASSETS.filter((a) => !existsSync(join(out, `${a}.bin`)))
  if (todo.length === 0) return out
  const from = performance.now()
  say(`kit: baking ${todo.join(', ')}`)
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), todo.length) }, async () => {
    for (let a = todo.shift(); a; a = todo.shift()) {
      const part = join(out, `${a}.${process.pid}.part`)
      await run(process.execPath, ['--no-warnings', join(kit, 'bake', 'one.ts'), a, part])
      renameSync(part, join(out, `${a}.bin`))
    }
  }))
  say(`kit: baked in ${((performance.now() - from) / 1000).toFixed(1)} s`)
  return out
}
