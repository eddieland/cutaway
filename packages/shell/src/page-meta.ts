/**
 * The page's title, description and address as the head states them. `index.html` holds the gallery's own, which
 * is all a link preview ever reads: those crawlers run no script. What is set here is for whatever does read the
 * live document: the tab, history, a bookmark, the share sheet, and a search engine that renders the page.
 */
export interface PageMeta {
    /** Without the site's name; it is added here. */
    readonly title: string
    readonly description: string
    /** The query that names this page and nothing else, such as `?x=02-frozen-frustum`. */
    readonly search: string
}

export interface PageMetaHandle {
    /** Describe the open page, or with `null` go back to what `index.html` said. */
    readonly set: (meta: PageMeta | null) => void
}

const SITE_NAME = 'Cutaway'

export function createPageMeta(): PageMetaHandle {
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    const tags = [
        document.querySelector<HTMLMetaElement>('meta[name="description"]'),
        document.querySelector<HTMLMetaElement>('meta[property="og:description"]'),
    ]
    const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]')
    const home = {
        title: document.title,
        ogTitle: ogTitle?.content ?? '',
        description: tags[0]?.content ?? '',
        // The canonical address is the public site's, so a preview deploy or a dev server never claims a page.
        url: canonical?.href ?? location.origin + location.pathname,
    }

    return {
        set(meta) {
            const url = meta === null ? home.url : new URL(meta.search, home.url).href
            document.title = meta === null ? home.title : `${meta.title} · ${SITE_NAME}`
            for (const tag of tags) {
                tag?.setAttribute('content', meta?.description ?? home.description)
            }
            ogTitle?.setAttribute('content', meta?.title ?? home.ogTitle)
            ogUrl?.setAttribute('content', url)
            canonical?.setAttribute('href', url)
        },
    }
}
