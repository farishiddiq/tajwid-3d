import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { buildSequence } from '../engine/sequence'
import { Timeline } from '../engine/timeline'
import ReadingBar from './ReadingBar'

// render di server tidak bisa berlangganan; pakai keadaan garis waktu saat ini
vi.mock('./useTimelineState', () => ({ useTimelineState: (tl: Timeline) => tl.state }))

/** papan bacaan tepat di tengah mad wajib */
const papan = (hideRule: boolean) => {
  const seq = buildSequence('جَآءَ')
  const mad = seq.steps.find((x) => x.rule?.rule === 'mad_wajib')!
  const timeline = new Timeline()
  timeline.state = { ...timeline.state, t: (mad.start + mad.end) / 2 }
  return renderToStaticMarkup(<ReadingBar seq={seq} timeline={timeline} hideRule={hideRule} />)
}

describe('papan bacaan', () => {
  it('menghitung harakat saat belajar', () => {
    expect(papan(false)).toContain('/ 4 harakat')
  })
  it('saat soal belum dijawab, panjang dan nama hukum tidak bocor', () => {
    const html = papan(true)
    expect(html).not.toContain('harakat')
    expect(html).not.toContain('Mad wajib')
  })
})
