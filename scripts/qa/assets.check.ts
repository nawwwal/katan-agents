/**
 * Tier 1: does every reference resolve?
 *
 * Sound ids name synth cues; card art and resource glyphs name paths under
 * `public`. Both are answered without a browser.
 */
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CUES } from '../../src/audio/cues'
import { SOUND_IDS } from '../../src/audio/soundbank'
import { DEVELOPMENT_ART, RESOURCE_IMAGE } from '../../src/ui/gameVisuals'

const root = fileURLToPath(new URL('../../', import.meta.url))
const publicPath = (url: string) => `${root}public${url}`

const missing: string[] = []
const empty: string[] = []

const resolves = (url: string) => {
  if (!url.startsWith('/')) return
  try {
    const stats = statSync(publicPath(url))
    if (!stats.size) empty.push(url)
  } catch {
    missing.push(url)
  }
}

assert.deepEqual(SOUND_IDS.filter((id) => !(id in CUES)), [], 'these sounds have no synth cue')
for (const url of Object.values(RESOURCE_IMAGE)) resolves(url)
for (const url of Object.values(DEVELOPMENT_ART)) resolves(url)

assert.deepEqual(missing, [], `these referenced files are not on disk: ${missing.join(', ')}`)
assert.deepEqual(empty, [], `these referenced files are zero bytes: ${empty.join(', ')}`)

console.log(`asset check passed: ${SOUND_IDS.length} sounds, ${Object.keys(RESOURCE_IMAGE).length + Object.keys(DEVELOPMENT_ART).length} images all resolve`)
