/**
 * Merge the slices of one capture run into one answer (D87).
 *
 *   node tools/capture/src/merge.ts <slices> <folder>
 *
 * `<folder>` holds what every slice left in `.lab/captures/`, in any layout; `<slices>` is how many the run was
 * planned as. Prints a report in Markdown, appends it to the job summary on GitHub, and fails if any check failed
 * or any slice is missing.
 */
import { globSync } from 'node:fs'
import { appendFile, readFile } from 'node:fs/promises'

import { mergeSlices, parseSlice } from './report.ts'
import type { SliceReport } from './report.ts'

const [expectedText = '', folder = ''] = process.argv.slice(2)
const expected = Number(expectedText)
if (!Number.isInteger(expected) || expected < 0 || folder === '') {
    console.error('Usage: node tools/capture/src/merge.ts <slices> <folder>')
    process.exit(1)
}
const files = globSync('**/slice-*-of-*.json', { cwd: folder })
const read = await Promise.all(files.map(async (file) => parseSlice(await readFile(`${folder}/${file}`, 'utf8'))))
const slices = read.filter((report): report is SliceReport => report !== null)
const merged =
    expected === 0
        ? { problems: [], markdown: '## Capture: nothing to capture\n\nNo change reaches an exhibit.\n' }
        : mergeSlices(slices, expected)
console.log(merged.markdown)
const summary = process.env['GITHUB_STEP_SUMMARY']
if (summary !== undefined) {
    await appendFile(summary, merged.markdown)
}
process.exit(merged.problems.length === 0 ? 0 : 1)
