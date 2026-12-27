// What a game's page shows until the game is built: the card picture, the ad's line, and what
// you will do. It runs through the same contract as a real game.

import { esc } from './dom.ts'
import type { MountGame } from './types.ts'

export const comingSoon: MountGame = (ctx) => {
  const { info } = ctx
  ctx.stage.classList.add('soon-stage')
  ctx.stage.innerHTML = `
    <div class="soon-art">${info.art}<p class="caption">${esc(info.caption)}</p></div>
    <div class="soon-body">
      <p class="stamp">Not built yet</p>
      <p class="soon-lead">${esc(info.pitch)}</p>
      <ol class="steps">${info.howTo.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <a class="btn" href="/">All games</a>
    </div>`
  return {
    destroy: () => ctx.stage.classList.remove('soon-stage'),
  }
}
