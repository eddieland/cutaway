// Paths: `/` is the launcher, `/<slug>` a game. Anything else is a missing page.

export type Route = { page: 'home' } | { page: 'game'; slug: string } | { page: 'missing' }

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Names a game may not take: they are, or may become, files the site serves, or mean something else to
 *  `pnpm capture`. */
export const RESERVED = new Set(['assets', 'index', 'favicon', 'apple-touch-icon', 'robots', 'api', 'site', 'kit'])

export function parse(pathname: string, isGame: (slug: string) => boolean): Route {
  const path = pathname.replace(/\/+$/, '').replace(/^\/+/, '')
  if (path === '') return { page: 'home' }
  if (SLUG.test(path) && isGame(path)) return { page: 'game', slug: path }
  return { page: 'missing' }
}

export const href = (slug: string): string => `/${slug}`
