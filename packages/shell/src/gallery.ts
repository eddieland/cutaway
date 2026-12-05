import { PALETTE, cssHex } from '@cutaway/core'
import type { CapabilityTier } from '@cutaway/core'

import { createClipPlayer } from './clip-player.ts'
import { el, formatCount, setText } from './dom.ts'
import { matchesSearch, prepareSearchText, queryWords } from './search.ts'
import type { SearchText } from './search.ts'
import { createSectionNav } from './section-nav.ts'
import type { NavSection } from './section-nav.ts'

export interface GalleryCard {
    readonly id: string
    /** "E2.2" */
    readonly number: string
    readonly title: string
    readonly teaches: string
    readonly needs: 'basic' | 'full'
    readonly live: boolean
    /** "signature exhibit", "stretch", "side quest", or "". */
    readonly note: string
    /** Optional screenshot, relative URL. */
    readonly thumb?: string
    /** Optional short film of the hook and the reveal, relative URL. Plays over the screenshot. */
    readonly clip?: string
}

/** The film that opens a wing: its best exhibit's clip, large, with a line on what the wing is about. */
export interface WingIntro {
    readonly card: GalleryCard
    /** That exhibit's clip again, filmed for this larger box: the card's own would be stretched to twice its size. */
    readonly clip: string
    /** One or two sentences under the wing's name. */
    readonly lede: string
}

/** A written piece about a wing (`?read=<wing>`). */
export interface WingPiece {
    readonly title: string
}

/** "How this was made": a heading, a few short paragraphs, and figures that back them up. */
export interface MadeSection {
    readonly items: readonly { readonly heading: string; readonly body: string }[]
    /** Measured numbers, shown large: "60 fps" over "every exhibit, iPhone 18 Pro Max". */
    readonly figures: readonly { readonly value: string; readonly label: string }[]
    /** Where the figures come from, in one line. */
    readonly source: string
}

export interface GalleryWing {
    readonly id: string
    readonly name: string
    readonly blurb: string
    readonly cards: readonly GalleryCard[]
    readonly intro?: WingIntro
    readonly piece?: WingPiece
}

export interface GalleryOptions {
    readonly pitch: string
    readonly sub: string
    /** What Cutaway is, in two sentences, under the hero. */
    readonly about: string
    readonly wings: readonly GalleryWing[]
    readonly made: MadeSection
    onOpen: (id: string) => void
    /** Open a wing's written piece. */
    onRead: (wing: string) => void
}

export interface Gallery {
    /** The hero's canvas goes in here. */
    readonly heroSlot: HTMLElement
    /** Called once the renderer has started and the device's tier is known. */
    setTier: (tier: CapabilityTier) => void
    /**
     * Which exhibit the hero runs, once the tier says which one the device can (D59): its call to action, and the
     * words around its two live numbers ("This town has", "objects. Only the", "inside the wedge are being drawn.").
     */
    setHero: (card: GalleryCard | undefined, words: readonly [string, string, string]) => void
    /** Live numbers from the hero scene. */
    setHeroStat: (drawn: number, total: number) => void
    setVisible: (visible: boolean) => void
    dispose: () => void
}

const LEGEND: readonly { key: keyof typeof PALETTE; label: string }[] = [
    { key: 'drawn', label: 'Drawn' },
    { key: 'rejectedFrustum', label: 'Rejected by the frustum' },
    { key: 'falsePositive', label: 'Passed, but not really in view' },
    { key: 'frustum', label: 'The culling camera' },
]

const REPO = 'https://github.com/eddieland/cutaway'

const FOOTER: readonly {
    title: string
    links: readonly { label: string; href: string; about: string }[]
}[] = [
    {
        title: 'The project',
        links: [
            { label: 'Source on GitHub', href: REPO, about: 'Every exhibit, package and tool.' },
            {
                label: 'Roadmap',
                href: `${REPO}/blob/main/docs/ROADMAP.md`,
                about: 'What is built and what comes next.',
            },
            {
                label: 'Exhibit briefs',
                href: `${REPO}/blob/main/docs/EXHIBITS.md`,
                about: 'What each exhibit teaches, and how it is checked.',
            },
            { label: 'Report a problem', href: `${REPO}/issues`, about: 'A bug, or a phone it does not run on.' },
        ],
    },
    {
        title: 'How it is made',
        links: [
            {
                label: 'Architecture',
                href: `${REPO}/blob/main/docs/ARCHITECTURE.md`,
                about: 'The layers, the frame and the phone budgets.',
            },
            {
                label: 'Decisions',
                href: `${REPO}/blob/main/docs/DECISIONS.md`,
                about: 'Why each thing is the way it is, and what it cost.',
            },
            {
                label: 'Tooling',
                href: `${REPO}/blob/main/docs/TOOLING.md`,
                about: 'The lint, the tests and the headless captures.',
            },
            {
                label: 'Instructions for agents',
                href: `${REPO}/blob/main/AGENTS.md`,
                about: 'The rules the agents writing this code work under.',
            },
        ],
    },
    {
        title: 'Built with',
        links: [
            {
                label: 'three.js',
                href: 'https://threejs.org/',
                about: 'The renderer, on WebGPU with a WebGL 2 fallback.',
            },
            {
                label: 'KayKit City Builder Bits',
                href: 'https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0',
                about: 'The art kit, by Kay Lousberg. CC0.',
            },
            {
                label: 'MIT license',
                href: `${REPO}/blob/main/LICENSE`,
                about: 'The code is free to read, use and change.',
            },
            {
                label: 'WebGPU Fundamentals',
                href: 'https://webgpufundamentals.org/',
                about: 'Where to learn the API underneath all of this.',
            },
        ],
    },
]

interface CardNode {
    readonly card: GalleryCard
    readonly node: HTMLAnchorElement
    readonly badge: HTMLElement
    readonly search: SearchText
}

/** The front door: pitch, live hero, and a card for every exhibit in the catalog. */
export function createGallery(root: HTMLElement, options: GalleryOptions): Gallery {
    const page = el('main', 'cw-gallery')

    const hero = el('section', 'cw-hero')
    const heroSlot = el('div', 'cw-hero-canvas')
    const heroShade = el('div', 'cw-hero-shade')
    const heroText = el('div', 'cw-hero-text')
    const stat = el('p', 'cw-hero-stat')
    const statDrawn = el('strong', '', '–')
    const statTotal = el('span', '', '–')
    const statBefore = el('span')
    const statMiddle = el('span')
    const statAfter = el('span')
    stat.append(el('span', 'cw-live-dot'), statBefore, statTotal, statMiddle, statDrawn, statAfter)
    // Both hold their place from the first paint, unseen, until the renderer says what to put in them: the
    // text above is anchored to the bottom of the hero, so anything that appeared late would push it up.
    stat.classList.add('is-pending')
    heroText.append(
        el('div', 'cw-eyebrow', 'Cutaway'),
        el('h1', 'cw-pitch', options.pitch),
        el('p', 'cw-sub', options.sub),
        stat,
    )
    const cta = el('a', 'cw-cta')
    cta.classList.add('is-pending')
    let ctaId = ''
    cta.addEventListener('click', (event) => {
        event.preventDefault()
        options.onOpen(ctaId)
    })
    heroText.append(cta)
    hero.append(heroSlot, heroShade, heroText)

    const legend = el('ul', 'cw-legend')
    for (const item of LEGEND) {
        const swatch = PALETTE[item.key]
        const li = el('li')
        const mark = el('span', `cw-legend-mark is-${swatch.style}`)
        mark.style.setProperty('--c', cssHex(swatch.hex))
        li.append(mark, item.label)
        legend.append(li)
    }
    const legendWrap = el('section', 'cw-legend-wrap')
    legendWrap.append(el('p', 'cw-legend-title', 'One visual language, in every exhibit'), legend)

    const clips = createClipPlayer()
    const about = el('section', 'cw-about')
    about.append(el('p', '', options.about))

    const wings = el('div', 'cw-wings')
    const cardNodes: CardNode[] = []
    const wingNodes: { name: string; section: HTMLElement; cards: CardNode[] }[] = []
    for (const wing of options.wings) {
        const section = el('section', 'cw-wing')
        const wingCards: CardNode[] = []
        const head = el('div', 'cw-wing-head')
        head.append(el('h2', '', wing.name), el('p', '', wing.blurb))
        section.append(head)
        if (wing.intro !== undefined || wing.piece !== undefined) {
            section.append(wingIntro(wing))
        }
        const grid = el('div', 'cw-cards')
        for (const card of wing.cards) {
            const node = el('a', `cw-card ${card.live ? 'is-live' : 'is-soon'}`)
            if (card.live) {
                node.href = `?x=${card.id}`
                node.addEventListener('click', (event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) {
                        return
                    }
                    event.preventDefault()
                    options.onOpen(card.id)
                })
            } else {
                node.setAttribute('aria-disabled', 'true')
            }
            const art = el('div', 'cw-card-art')
            if (card.thumb !== undefined) {
                art.append(still(card.thumb))
            }
            if (card.clip !== undefined && card.live) {
                clips.add(art, card.clip, node)
            }
            art.append(el('span', 'cw-card-number', card.number))
            const status = el('span', 'cw-card-status', card.live ? 'Live' : 'Coming soon')
            art.append(status)
            const body = el('div', 'cw-card-body')
            const titleRow = el('h3', '', card.title)
            body.append(titleRow)
            if (card.note !== '') {
                body.append(el('span', 'cw-card-note', card.note))
            }
            body.append(el('p', 'cw-card-teaches', card.teaches))
            const badge = el(
                'span',
                'cw-card-tier',
                card.needs === 'full' ? 'Needs WebGPU compute' : 'Runs almost anywhere',
            )
            body.append(badge)
            node.append(art, body)
            grid.append(node)
            const search = prepareSearchText(card.number, card.title, wing.name, card.note, card.teaches)
            const item = { card, node, badge, search }
            cardNodes.push(item)
            wingCards.push(item)
        }
        section.append(grid)
        wings.append(section)
        wingNodes.push({ name: wing.name, section, cards: wingCards })
    }

    /** The wing's film and its piece: what the wing is about before its cards. */
    function wingIntro(wing: GalleryWing): HTMLElement {
        const intro = el('div', 'cw-wing-intro')
        const text = el('div', 'cw-wing-text')
        if (wing.intro !== undefined) {
            text.append(el('p', 'cw-wing-lede', wing.intro.lede))
        }
        if (wing.piece !== undefined) {
            const read = el('a', 'cw-wing-read')
            read.href = `?read=${wing.id}`
            read.append(el('span', 'cw-wing-read-kind', 'Read'), el('span', '', wing.piece.title))
            read.addEventListener('click', (event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) {
                    return
                }
                event.preventDefault()
                options.onRead(wing.id)
            })
            text.append(read)
        }
        intro.append(text)
        if (wing.intro !== undefined) {
            const { card, clip } = wing.intro
            const film = el('a', 'cw-wing-film')
            film.href = `?x=${card.id}`
            film.addEventListener('click', (event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) {
                    return
                }
                event.preventDefault()
                options.onOpen(card.id)
            })
            const art = el('div', 'cw-wing-art')
            if (card.thumb !== undefined) {
                art.append(still(card.thumb))
            }
            clips.add(art, clip, film)
            const caption = el('span', 'cw-wing-caption')
            caption.append(el('strong', '', card.number), ` ${card.title}`)
            art.append(caption)
            film.append(art)
            intro.append(film)
        }
        return intro
    }

    const empty = el('div', 'cw-search-empty')
    const emptyText = el('p')
    const emptyClear = el('button', 'cw-search-clear', 'Show every exhibit')
    emptyClear.type = 'button'
    empty.append(emptyText, emptyClear)
    empty.hidden = true
    wings.append(empty)

    const search = createSearch(cardNodes.length, cardNodes.filter(({ card }) => card.live).length, () => {
        const words = queryWords(search.input.value)
        const liveOnly = search.liveOnly()
        let shown = 0
        for (const wing of wingNodes) {
            let shownInWing = 0
            for (const item of wing.cards) {
                const match = (!liveOnly || item.card.live) && matchesSearch(item.search, words)
                item.node.hidden = !match
                shownInWing += match ? 1 : 0
            }
            wing.section.hidden = shownInWing === 0
            shown += shownInWing
        }
        search.setShown(shown, words.length > 0 || liveOnly)
        // While searching, the cards are what matters: the wings' films step aside.
        wings.classList.toggle('is-filtered', words.length > 0 || liveOnly)
        empty.hidden = shown > 0
        const query = search.input.value.trim()
        setText(emptyText, `No ${liveOnly ? 'live ' : ''}exhibit matches “${query}”.`)
    })
    emptyClear.addEventListener('click', () => {
        search.clear()
        search.input.focus()
    })

    const footer = el('footer', 'cw-footer')
    const columns = el('nav', 'cw-footer-columns')
    columns.setAttribute('aria-label', 'About this project')
    for (const column of FOOTER) {
        const section = el('section', 'cw-footer-column')
        const list = el('ul')
        for (const link of column.links) {
            const anchor = el('a', '', link.label)
            anchor.href = link.href
            // A new tab: coming back to this one would otherwise start the renderer again.
            anchor.target = '_blank'
            anchor.rel = 'noopener'
            const li = el('li')
            li.append(anchor, el('span', '', link.about))
            list.append(li)
        }
        section.append(el('h2', '', column.title), list)
        columns.append(section)
    }
    let liveCount = 0
    let cardCount = 0
    for (const wing of options.wings) {
        for (const card of wing.cards) {
            cardCount += 1
            liveCount += card.live ? 1 : 0
        }
    }
    // What the project is and how it was made are said above, in the page's own sections.
    footer.append(
        columns,
        el(
            'p',
            'cw-footer-meta',
            `${liveCount} of ${cardCount} exhibits live · One runtime dependency · Code MIT · Art CC0`,
        ),
    )

    const keys = new AbortController()
    // "/" jumps to the search, as on most sites that have one.
    addEventListener(
        'keydown',
        (event) => {
            if (page.hidden !== false || event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) {
                return
            }
            const target = event.target
            if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
                return
            }
            event.preventDefault()
            search.input.focus()
        },
        { signal: keys.signal },
    )

    const made = madeSection(options.made)
    const sections: NavSection[] = [{ label: 'Search', detail: '', target: search.root }]
    for (const wing of wingNodes) {
        const count = wing.cards.length
        sections.push({ label: wing.name, detail: `${count} exhibit${count === 1 ? '' : 's'}`, target: wing.section })
    }
    sections.push({ label: 'How this was made', detail: '', target: made })
    const sectionNav = createSectionNav(sections, hero)

    page.append(hero, about, legendWrap, search.root, wings, made, footer, sectionNav.root)
    root.append(page)

    return {
        heroSlot,
        setTier(tier) {
            page.dataset['tier'] = tier
            for (const { card, node, badge } of cardNodes) {
                const blocked = tier === 'none' || (card.needs === 'full' && tier !== 'full')
                node.classList.toggle('is-blocked', blocked)
                if (!blocked) {
                    continue
                }
                badge.textContent =
                    tier === 'none'
                        ? 'Needs WebGPU or WebGL 2: not on this device'
                        : 'Needs WebGPU compute: not on this device'
            }
            hero.classList.toggle('is-static', tier === 'none')
            // With no renderer there is no scene to fade in and no live number to wait for.
            stat.hidden = tier === 'none'
        },
        setHero(card, words) {
            cta.hidden = card === undefined
            cta.classList.remove('is-pending')
            if (card !== undefined) {
                ctaId = card.id
                cta.href = `?x=${card.id}`
                setText(cta, `Open ${card.title}`)
            }
            setText(statBefore, `Live. ${words[0]} `)
            setText(statMiddle, ` ${words[1]} `)
            setText(statAfter, ` ${words[2]}`)
        },
        setHeroStat(drawn, total) {
            stat.classList.remove('is-pending')
            // The first numbers mean the scene is drawing: it fades in instead of popping.
            hero.classList.add('is-live')
            setText(statDrawn, formatCount(drawn))
            setText(statTotal, formatCount(total))
        },
        setVisible(visible) {
            page.hidden = !visible
            if (!visible) {
                clips.pauseAll()
            }
        },
        dispose() {
            clips.dispose()
            sectionNav.dispose()
            keys.abort()
            page.remove()
        },
    }
}

/** A card's screenshot. It fades in once decoded, so a slow connection fills the grid in and does not pop it in. */
function still(src: string): HTMLImageElement {
    const img = el('img')
    img.alt = ''
    img.loading = 'lazy'
    img.decoding = 'async'
    img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true })
    img.src = src
    return img
}

/** How this was made: who does what, and what the phone said. */
function madeSection(made: MadeSection): HTMLElement {
    const section = el('section', 'cw-made')
    section.append(el('h2', '', 'How this was made'))
    const items = el('div', 'cw-made-items')
    for (const item of made.items) {
        const block = el('div', 'cw-made-item')
        block.append(el('h3', '', item.heading), el('p', '', item.body))
        items.append(block)
    }
    const figures = el('dl', 'cw-made-figures')
    for (const figure of made.figures) {
        const cell = el('div')
        cell.append(el('dt', '', figure.label), el('dd', '', figure.value))
        figures.append(cell)
    }
    section.append(items, figures, el('p', 'cw-made-source', made.source))
    return section
}

interface Search {
    readonly root: HTMLElement
    readonly input: HTMLInputElement
    liveOnly: () => boolean
    /** How many cards the filter left, and whether any filter is on. */
    setShown: (shown: number, filtered: boolean) => void
    /** Empty the query, turn off "Live only", and show everything again. */
    clear: () => void
}

/** The search box and its "Live only" switch. `onChange` runs after every edit to either. */
function createSearch(total: number, live: number, onChange: () => void): Search {
    const root = el('section', 'cw-search')
    root.setAttribute('role', 'search')
    const row = el('div', 'cw-search-row')
    const field = el('label', 'cw-search-field')
    const input = el('input')
    input.type = 'search'
    input.name = 'q'
    input.placeholder = 'Search: frustum, LOD, noise, E3.3'
    input.setAttribute('aria-label', 'Search the exhibits')
    input.setAttribute('enterkeyhint', 'search')
    input.autocomplete = 'off'
    input.spellcheck = false
    const hint = el('kbd', 'cw-search-key', '/')
    hint.setAttribute('aria-hidden', 'true')
    field.append(el('span', 'cw-search-icon'), input, hint)
    const liveButton = el('button', 'cw-search-live', 'Live only')
    liveButton.type = 'button'
    liveButton.setAttribute('aria-pressed', 'false')
    row.append(field, liveButton)
    const count = el('p', 'cw-search-count')
    count.setAttribute('aria-live', 'polite')
    const everything = `${total} exhibits, ${live} live`
    count.textContent = everything
    root.append(row, count)

    let liveOnly = false
    function setLiveOnly(on: boolean): void {
        liveOnly = on
        liveButton.setAttribute('aria-pressed', String(on))
    }
    input.addEventListener('input', onChange)
    liveButton.addEventListener('click', () => {
        setLiveOnly(!liveOnly)
        onChange()
    })
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            // On a phone this drops the keyboard, which otherwise covers the results.
            input.blur()
        } else if (event.key === 'Escape') {
            // Escape empties the box first, then leaves it.
            if (input.value === '') {
                input.blur()
                return
            }
            event.preventDefault()
            input.value = ''
            onChange()
        }
    })

    return {
        root,
        input,
        liveOnly: () => liveOnly,
        setShown(shown, filtered) {
            setText(count, filtered ? `${shown} of ${total} exhibits` : everything)
        },
        clear() {
            input.value = ''
            setLiveOnly(false)
            onChange()
        },
    }
}
