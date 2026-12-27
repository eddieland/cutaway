import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('workshop links and the initial study frame load at clean URLs', async () => {
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, ws: false } })
    try {
        await server.listen()
        const address = server.httpServer?.address()
        assert.ok(address && typeof address === 'object')
        const base = new URL(`http://127.0.0.1:${address.port}`)

        async function page(url: URL) {
            assert.doesNotMatch(url.pathname, /\.html$/)
            const response = await fetch(url, { redirect: 'error' })
            assert.equal(response.status, 200, url.pathname)
            assert.match(response.headers.get('content-type') ?? '', /^text\/html/)
            return response.text()
        }

        const workshop = new URL('/workshop', base)
        const list = await page(workshop)
        const links = [...list.matchAll(/<a href="([^"]+)"/g)]
        assert.ok(links.length)
        for (const [, href] of links) {
            assert.ok(href)
            await page(new URL(href, workshop))
        }

        const parts = new URL('/workshop/menu-parts', base)
        const source = (await page(parts)).match(/<iframe [^>]*src="([^"]+)"/)?.[1]
        assert.ok(source)
        const frame = new URL(source, parts)
        assert.equal(frame.searchParams.get('menuPose'), 'pack')
        await page(frame)
    } finally {
        await server.close()
    }
})
