import { bundle } from './bundle.ts'

for (const id of 'abcd') {
    // oxlint-disable-next-line no-await-in-loop -- one rendering stack in the builder's memory at a time.
    const { bytes } = await bundle(id, `import '../../${id}/main.ts'`, '')
    process.stdout.write(`dist/${id}/  ${bytes} gzip bytes\n`)
}
