// The Vite side: `virtual:kit` is a table from an asset's name to its URL. In a build the files are
// emitted with a hash in their name; in development they come from the cache.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Plugin } from 'vite'

import { ASSETS, bake } from './bake.ts'

const ID = 'virtual:kit'

export function kit(root = process.cwd()): Plugin {
  let building = false
  return {
    name: 'kit',
    configResolved: (c) => void (building = c.command === 'build'),
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    async load(id) {
      if (id !== `\0${ID}`) return null
      if (!building) return `export default { ${ASSETS.map((a) => `${a}: '/@kit/${a}.bin'`).join(', ')} }`
      const dir = await bake(root, (line) => console.log(line))
      const urls = ASSETS.map((a) => {
        const ref = this.emitFile({ type: 'asset', name: `kit-${a}.bin`, source: readFileSync(join(dir, `${a}.bin`)) })
        return `${a}: import.meta.ROLLUP_FILE_URL_${ref}`
      })
      return `export default { ${urls.join(', ')} }`
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = /^\/@kit\/([a-z]+)\.bin/.exec(req.url ?? '')?.[1]
        if (!name) return next()
        bake(root, (line) => server.config.logger.info(line)).then(
          (dir) => {
            res.setHeader('content-type', 'application/octet-stream')
            res.end(readFileSync(join(dir, `${name}.bin`)))
          },
          (err: unknown) => next(err),
        )
      })
    },
  }
}
