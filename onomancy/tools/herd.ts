// Pictures of the creatures that words give in the game, side by side. Usage:
//   pnpm herd [--words marmalade,thunder] [--out herd] [--size phone|desktop|square|WxH] [--cols 5] [--scale 2]
//             [--query 'angle=30&age=0.6&flat=1&zoom=face']
// Each word gives the creature that it gives in the game: the shrine reads it, and `looksOf` dresses it. `--query` goes to the sheet of
// the lab (`src/stage/lab/sheet.ts`). The pictures land in .shots/, as those of `pnpm shot` do.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import { loadContent } from '../src/content/validate.ts'
import { canonicalKeyword } from '../src/portal/index.ts'
import { looksOf } from '../src/ranch/animal.ts'
import { consultShrine } from '../src/sim/index.ts'

const THIRTY =
    'marmalade,thunder,biscuit,pebble,moon,whisper,Etta,pickle,snowdrop,Oskar,zigzag,mum,noodle,Fable,tuesday,' +
    'grandpa,rocket,blubber,ink,kiki,harbour,plum,Mr Fox,lantern,oak,sneeze,velvet,toast,xylophone,goodnight'

const { values } = parseArgs({
    options: {
        words: { type: 'string', default: THIRTY },
        out: { type: 'string', default: 'herd' },
        size: { type: 'string', default: '390x844' },
        cols: { type: 'string', default: '5' },
        scale: { type: 'string', default: '2' },
        query: { type: 'string', default: 'angle=30' },
    },
})
const content = loadContent()
const herd = values.words
    .split(',')
    .map((word) => looksOf(consultShrine(canonicalKeyword(word), content), content.tuning.shrine.temper.spread))
mkdirSync('.shots', { recursive: true })
writeFileSync(`.shots/${values.out}.json`, JSON.stringify(herd))
const page = `lab.html?view=sheet&cols=${values.cols}&from=/.shots/${values.out}.json&${values.query}`
const shot = spawnSync(
    'pnpm',
    ['shot', page, '--out', values.out, '--size', values.size, '--scale', values.scale, '--at', '0'],
    { stdio: 'inherit' },
)
process.exit(shot.status ?? 1)
