// A game's page: the common header over the stage, and the run of the game in it. Opening a game
// loads its module; restart, sound, the help sheet, pausing when the tab hides, and leaving all
// go through here, so a game only has to implement `MountGame`.

import { CannotPlay } from './cannot.ts'
import { esc, gameColors, html, must } from './dom.ts'
import { makeEndCard } from './endcard.ts'
import { makeHeader } from './header.ts'
import { comingSoon } from './placeholder.ts'
import { gameStore, sound } from './saved.ts'
import type { GameContext, GameInfo, GameModule, MountGame, RunningGame } from './types.ts'

export function openGame(root: HTMLElement, info: GameInfo, exit: () => void): () => void {
  const page = new AbortController()
  let mount: MountGame | null = null
  let running: RunningGame | null = null
  let run: AbortController | null = null
  let muteListeners: ((muted: boolean) => void)[] = []

  // Paused while any reason holds: the tab is hidden, or the help sheet is open.
  const pauses = new Set<string>()
  const pause = (why: string, on: boolean) => {
    const before = pauses.size > 0
    if (on) pauses.add(why)
    else pauses.delete(why)
    const after = pauses.size > 0
    end.hold(after)
    if (after && !before) running?.pause?.()
    if (!after && before) running?.resume?.()
  }

  const header = makeHeader(info, {
    restart: info.load ? () => restart() : undefined,
    sound: () => setMuted(!sound.muted),
    help: () => setHelp(Boolean(sheet.hidden)),
  })

  const el = html(`
    <div class="play" style="${gameColors(info.colors)}">
      <div class="column">
        <div class="stage-wrap">
          <div class="stage" role="application" aria-label="${esc(info.title)}"></div>
          <div class="sheet" hidden>
            <div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
              <p class="caption">${esc(info.caption)}</p>
              <h2 id="sheet-title">How to play</h2>
              <ol class="steps">${info.howTo.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
              <button class="btn" data-close>Got it</button>
            </div>
          </div>
        </div>
      </div>
    </div>`)
  must(el, '.column').prepend(header.el)
  const stage = must(el, '.stage')
  const sheet = must(el, '.sheet')
  // Over the stage and under the help sheet.
  const end = makeEndCard()
  sheet.before(end.el)

  document.title = `${info.title} · realgameplay`
  document.body.dataset.page = 'game'
  root.replaceChildren(el)
  header.muted(sound.muted)

  function setMuted(value: boolean) {
    sound.muted = value
    header.muted(value)
    for (const fn of muteListeners) fn(value)
  }

  function setHelp(open: boolean) {
    sheet.hidden = !open
    header.helpOpen(open)
    pause('help', open)
    if (open) must(sheet, '[data-close]').focus()
  }

  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || (e.target as Element).closest('[data-close]')) setHelp(false)
  })

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape' && !sheet.hidden) setHelp(false)
      else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey) setMuted(!sound.muted)
    },
    { signal: page.signal },
  )
  document.addEventListener('visibilitychange', () => pause('hidden', document.hidden), { signal: page.signal })

  function start() {
    if (!mount) return
    run = new AbortController()
    const { signal } = run
    muteListeners = []
    stage.replaceChildren()
    const ctx: GameContext = {
      info,
      stage,
      header: header.api,
      sound: {
        get muted() {
          return sound.muted
        },
        onChange: (fn) => muteListeners.push(fn),
      },
      store: gameStore(info.slug),
      signal,
      exit,
      // A late call from a run that is over must not touch the next one's card.
      end: {
        show: (r) => void (signal.aborted || end.show(r)),
        hide: () => void (signal.aborted || end.hide()),
      },
    }
    try {
      running = mount(ctx)
    } catch (err) {
      console.error(`Could not start ${info.slug}`, err)
      stop()
      note(err instanceof CannotPlay ? err.message : 'This game didn’t start.', start)
      return
    }
    if (pauses.size > 0) running.pause?.()
  }

  function stop() {
    end.hide()
    running?.destroy?.()
    running = null
    run?.abort()
    run = null
    header.reset()
  }

  function restart() {
    if (running?.restart) {
      end.hide()
      header.reset()
      running.restart()
    } else {
      stop()
      start()
    }
  }

  /** Say what went wrong, on the stage, with a button to try again. */
  function note(text: string, again: () => void) {
    stage.innerHTML = `<p class="stage-note">${esc(text)} <button class="btn" data-retry>Try again</button></p>`
    must(stage, '[data-retry]').addEventListener('click', again, { once: true })
  }

  async function load() {
    stage.innerHTML = '<p class="stage-note">Loading…</p>'
    try {
      const game: GameModule = info.load ? await info.load() : { default: comingSoon }
      await game.ready?.()
      mount = game.default
    } catch (err) {
      if (page.signal.aborted) return
      console.warn(`Could not load ${info.slug}`, err)
      note('This game didn’t load.', () => void load())
      return
    }
    if (!page.signal.aborted) start()
  }

  void load()

  return () => {
    stop()
    page.abort()
    delete document.body.dataset.page
  }
}
