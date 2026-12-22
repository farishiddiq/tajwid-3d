import { describe, expect, it, vi } from 'vitest'
import { DURATION, Timeline } from './timeline'

const siap = () => {
  const tl = new Timeline()
  tl.state = { ...tl.state, playing: true, t: DURATION - 0.05 }
  const selesai = vi.fn()
  tl.onEnd(selesai)
  return { tl, selesai }
}

describe('loop', () => {
  it('bawaan: berulang terus, dan tiap putaran dihitung selesai', () => {
    const { tl, selesai } = siap()
    expect(tl.tick(0.1)).toBe(true)
    expect(tl.state.playing).toBe(true)
    expect(tl.state.t).toBeCloseTo(0.05)
    expect(selesai).toHaveBeenCalledTimes(1)
  })
  it('dimatikan: berhenti di akhir', () => {
    const { tl, selesai } = siap()
    tl.setLoop(false)
    expect(tl.tick(0.1)).toBe(false)
    expect(tl.state).toMatchObject({ playing: false, t: DURATION })
    expect(selesai).toHaveBeenCalledTimes(1)
  })
})
