import assert from 'node:assert/strict'
import { test } from 'node:test'

import { changedKeys, selectAffected, shard, thirdPartyChanged } from './affected.ts'

const EXHIBITS = ['flow', 'siege', 'town']

/** A small repository: three exhibits, a package with an index, and the three roots that reach everything. */
const SOURCES = new Map([
    [
        'apps/lab/src/main.ts',
        "import '@cutaway/shell/style.css'\nimport { mount } from '@cutaway/kit'\n" +
            "import { REGISTRY } from './registry.ts'\n",
    ],
    ['apps/lab/src/registry.ts', "export const REGISTRY = { flow: () => import('@cutaway/exhibit-flow') }\n"],
    ['tools/bake/src/bake.ts', "import { palette } from '@cutaway/core'\n"],
    ['tools/capture/src/capture.ts', "import { SHOTS } from './shots.ts'\n"],
    ['packages/kit/src/index.ts', "export { mount } from './mount.ts'\nexport { helper } from './helper.ts'\n"],
    ['packages/kit/src/mount.ts', "import { clock } from '@cutaway/core'\nexport const mount = 1\n"],
    ['packages/kit/src/helper.ts', 'export const helper = 1\n'],
    [
        'packages/core/src/index.ts',
        [
            "export { clock } from './clock.ts'",
            "export { palette } from './palette.ts'",
            "export {\n    field,\n    type Field,\n    steer as steerAgent,\n} from './field.ts'",
            "export { siege } from './siege.ts'",
            "export type { Shape } from './shape.ts'",
            "export { unused } from './unused.ts'",
        ].join('\n'),
    ],
    ['packages/core/src/field.ts', "import { grid } from './grid.ts'\nimport type { Shape } from './shape.ts'\n"],
    ['exhibits/flow/src/index.ts', "import { helper } from '@cutaway/kit'\nimport { scene } from './scene.ts'\n"],
    [
        'exhibits/flow/src/scene.ts',
        "import { field, type Field } from '@cutaway/core'\nnew Worker(new URL('./worker.ts', import.meta.url))\n",
    ],
    ['exhibits/flow/src/worker.ts', "import { steerAgent } from '@cutaway/core'\n"],
    ['exhibits/siege/src/index.ts', "import { field, siege } from '@cutaway/core'\n"],
    ['exhibits/town/src/index.ts', "import type { Shape } from '@cutaway/core'\n"],
])

function select(...changed: string[]): string {
    const { exhibits } = selectAffected(changed, EXHIBITS, SOURCES)
    return exhibits === 'all' ? 'all' : [...exhibits].toSorted().join(' ')
}

test('a file in an exhibit selects that exhibit, and its tests and notes select nothing', () => {
    assert.equal(select('exhibits/flow/src/scene.ts'), 'flow')
    assert.equal(select('exhibits/flow/package.json', 'exhibits/town/src/xray.ts'), 'flow town')
    assert.equal(select('exhibits/flow/NOTES.md', 'exhibits/flow/src/technique.test.ts'), '')
    assert.equal(select('exhibits/gone/src/index.ts'), '')
})

test('a shared file selects the exhibits that import its names through the index', () => {
    assert.equal(select('packages/core/src/siege.ts'), 'siege')
    assert.equal(select('packages/core/src/field.ts'), 'flow siege')
    // Reached through field.ts, not asked for by name.
    assert.equal(select('packages/core/src/grid.ts'), 'flow siege')
    assert.equal(select('packages/kit/src/helper.ts'), 'flow')
})

test('a type-only import reaches nothing, and neither does a file nobody imports', () => {
    assert.equal(select('packages/core/src/shape.ts'), '')
    assert.equal(select('packages/core/src/unused.ts'), '')
    assert.equal(select('packages/core/src/index.ts'), '')
})

test('what the boot, the bake or the harness loads selects everything', () => {
    assert.equal(select('apps/lab/src/main.ts'), 'all')
    assert.equal(select('packages/kit/src/mount.ts'), 'all')
    assert.equal(select('packages/core/src/clock.ts'), 'all')
    assert.equal(select('packages/shell/src/style.css'), 'all')
    assert.equal(select('packages/core/src/palette.ts'), 'all')
    assert.equal(select('tools/bake/src/bake.ts'), 'all')
    assert.equal(select('tools/capture/src/capture.ts'), 'all')
})

test('a file the selection does not know selects everything', () => {
    assert.equal(select('package.json'), 'all')
    assert.equal(select('.github/workflows/ci.yml'), 'all')
    assert.equal(select('apps/lab/index.html'), 'all')
    assert.equal(select('apps/lab/vite.config.ts'), 'all')
    assert.equal(select('assets/kit/tree.glb'), 'all')
})

test('documents, lint settings and the other tools select nothing', () => {
    const quiet = ['docs/ROADMAP.md', 'AGENTS.md', '.oxlintrc.json', 'tools/capture/src/clips.ts', 'vercel.json']
    assert.equal(select(...quiet, 'apps/lab/public/thumbs/flow.jpg', 'apps/lab/package.json'), '')
    // Compared entry by entry by the caller.
    assert.equal(select('tools/capture/src/shots.ts', 'packages/kit/src/catalog.ts', 'package-lock.json'), '')
})

test("the app's files beside its boot select the gallery and no exhibit", () => {
    assert.equal(select('apps/lab/src/registry.ts'), '')
    assert.equal(selectAffected(['apps/lab/src/registry.ts'], EXHIBITS, SOURCES).gallery, true)
    assert.equal(selectAffected(['exhibits/flow/src/scene.ts'], EXHIBITS, SOURCES).gallery, false)
    assert.equal(selectAffected(['package.json'], EXHIBITS, SOURCES).gallery, true)
})

test('changedKeys names the keys whose entries were edited, added or removed', () => {
    const before = [
        { exhibit: 'flow', shot: 'hook', expect: { agents: [1, 2] } },
        { exhibit: 'flow', shot: 'lens', expect: {} },
        { exhibit: 'siege', shot: 'hook', expect: {} },
        { exhibit: 'town', shot: 'hook', expect: {} },
    ]
    const after = [
        { exhibit: 'flow', shot: 'hook', expect: { agents: [1, 3] } },
        { exhibit: 'flow', shot: 'lens', expect: {} },
        { exhibit: 'siege', shot: 'hook', expect: {} },
        { exhibit: 'crowd', shot: 'hook', expect: {} },
    ]
    assert.deepEqual(changedKeys(before, after, (entry) => entry.exhibit).toSorted(), ['crowd', 'flow', 'town'])
    assert.deepEqual(
        changedKeys(before, before, (entry) => entry.exhibit),
        [],
    )
})

/** A lockfile with three at a version and a workspace for each exhibit. */
function lock(three: string, workspaces: readonly string[]): string {
    const packages: Record<string, object> = { 'node_modules/three': { version: three } }
    for (const id of workspaces) {
        packages[`exhibits/${id}`] = { name: `@cutaway/exhibit-${id}`, dependencies: { three } }
        packages[`node_modules/@cutaway/exhibit-${id}`] = { resolved: `exhibits/${id}`, link: true }
    }
    return JSON.stringify({ packages })
}

test('thirdPartyChanged ignores a new workspace and notices a new version', () => {
    assert.equal(thirdPartyChanged(lock('0.187.0', ['flow']), lock('0.187.0', ['flow', 'siege'])), false)
    assert.equal(thirdPartyChanged(lock('0.187.0', ['flow']), lock('0.188.0', ['flow'])), true)
})

test('shard keeps every exhibit once, balances by weight, and is the same every time', () => {
    const weights: Record<string, number> = { a: 9, b: 5, c: 4, d: 3, e: 2, f: 1 }
    const groups = shard(Object.keys(weights).toReversed(), (id) => weights[id] ?? 0, 3)
    assert.deepEqual(groups, [['a'], ['b', 'e', 'f'], ['c', 'd']])
    assert.deepEqual(
        shard(['a'], () => 1, 3),
        [['a'], [], []],
    )
})
