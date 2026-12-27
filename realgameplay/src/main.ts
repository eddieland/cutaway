// The single page: `/` is the launcher, `/<slug>` a game. Links inside the site change the page
// without a reload, so a game's module loads once and the launcher keeps its scroll.

import '@fontsource/lilita-one'
import './style.css'

import { bySlug, GAMES } from './games/registry.ts'
import { openHome, openMissing } from './launcher/home.ts'
import { parse, type Route } from './router.ts'
import { must } from './shell/dom.ts'
import { openGame } from './shell/play.ts'

declare global {
  interface Window {
    /** For scripts/capture.ts and the console. */
    realgameplay?: { route: () => Route; games: () => string[]; catalog: () => { slug: string; ready: boolean }[] }
  }
}

const root = must(document, '#app')
let route: Route = { page: 'home' }
let leave: (() => void) | null = null
let homeScroll = 0

history.scrollRestoration = 'manual'

function render(): void {
  if (route.page === 'home') homeScroll = window.scrollY
  leave?.()
  leave = null
  route = parse(location.pathname, (slug) => bySlug(slug) !== undefined)
  if (route.page === 'home') {
    leave = openHome(root)
    window.scrollTo(0, homeScroll)
  } else if (route.page === 'game') {
    leave = openGame(root, bySlug(route.slug)!, () => go('/'))
    window.scrollTo(0, 0)
  } else {
    leave = openMissing(root)
  }
}

function go(path: string): void {
  if (path !== location.pathname) history.pushState(null, '', path)
  render()
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const a = (e.target as Element).closest('a')
  if (!a || a.target || a.hasAttribute('download')) return
  const url = new URL(a.href)
  if (url.origin !== location.origin) return
  e.preventDefault()
  go(url.pathname)
})

window.addEventListener('popstate', render)

window.realgameplay = {
  route: () => route,
  games: () => GAMES.map((g) => g.slug),
  catalog: () => GAMES.map((g) => ({ slug: g.slug, ready: Boolean(g.load) })),
}

render()
