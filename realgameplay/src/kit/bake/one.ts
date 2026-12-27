// `node src/kit/bake/one.ts <asset> <file>`: bake one asset. bake.ts runs one of these per core.

import { writeFileSync } from 'node:fs'

import { make, RECIPES, type AssetName } from './recipes.ts'

const [name, file] = process.argv.slice(2)
if (!name || !file || !(name in RECIPES)) throw new Error(`Which asset? One of ${Object.keys(RECIPES).join(', ')}, and a file to write.`)
writeFileSync(file, make(name as AssetName))
