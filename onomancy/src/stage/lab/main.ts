/// <reference types="vite/client" />
// Development pages, never part of the build: lab.html?view=<file in this folder>&...
const views = import.meta.glob<{ run: (params: URLSearchParams, canvas: HTMLCanvasElement) => void | Promise<void> }>([
    './*.ts',
    '!./main.ts',
])
const params = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')
const load = views[`./${params.get('view') ?? 'sheet'}.ts`]
if (canvas && load) {
    const view = await load()
    await view.run(params, canvas)
}
