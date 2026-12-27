// `/kit.html?game`: a game made with the kit, in the site's shell. scripts/kit.ts checks here what
// only the two together can get wrong: a failed download, restarts, a browser without WebGL.

import '@fontsource/lilita-one/400.css'
import '../../style.css'

import { openGame } from '../../shell/play.ts'
import type { GameInfo } from '../../shell/types.ts'

const info: GameInfo = {
  slug: 'kit-example', title: 'Kit example', pitch: 'Run.', caption: 'RUN!', howTo: ['Watch him run.', 'That is all.'],
  colors: { sky: '#57b8ff', ground: '#ff8fb8', accent: '#ffcf1f' }, art: '',
  load: () => import('./game.ts'),
}
const leave = openGame(document.body, info, () => {})

declare global {
  interface Window {
    leave?: () => void
  }
}
window.leave = leave
