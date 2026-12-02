import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseInline, parseMarkdown } from './markdown.ts'

test('blocks: headings, paragraphs joined across lines, lists and quotes', () => {
    const blocks = parseMarkdown(
        [
            '# Title',
            '',
            'One line',
            'and the next.',
            '',
            '## Part',
            '',
            '- first',
            '  wrapped',
            '- second',
            '',
            '> A quote, **bold** at',
            '> its start.',
            '',
            '> A plain quote.',
        ].join('\n'),
    )
    assert.deepEqual(
        blocks.map((block) => block.kind),
        ['h1', 'p', 'h2', 'list', 'quote', 'quote'],
    )
    assert.deepEqual(blocks[1], { kind: 'p', content: [{ kind: 'text', text: 'One line and the next.' }] })
    const list = blocks[3]
    assert.deepEqual(list?.kind === 'list' ? list.items : [], [
        [{ kind: 'text', text: 'first wrapped' }],
        [{ kind: 'text', text: 'second' }],
    ])
    assert.deepEqual(blocks[4], {
        kind: 'quote',
        content: [
            { kind: 'text', text: 'A quote, ' },
            { kind: 'strong', children: [{ kind: 'text', text: 'bold' }] },
            { kind: 'text', text: ' at its start.' },
        ],
    })
})

test('inline marks, nested, and snake_case left alone', () => {
    assert.deepEqual(
        parseInline('a **bold [link](?x=02-frozen-frustum)** and `code_name` and _em_ and snake_case_name'),
        [
            { kind: 'text', text: 'a ' },
            {
                kind: 'strong',
                children: [
                    { kind: 'text', text: 'bold ' },
                    { kind: 'link', href: '?x=02-frozen-frustum', children: [{ kind: 'text', text: 'link' }] },
                ],
            },
            { kind: 'text', text: ' and ' },
            { kind: 'code', text: 'code_name' },
            { kind: 'text', text: ' and ' },
            { kind: 'em', children: [{ kind: 'text', text: 'em' }] },
            { kind: 'text', text: ' and snake_case_name' },
        ],
    )
})
