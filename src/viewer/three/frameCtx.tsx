import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react'
import { computeFrame, type Frame } from '../../engine/frame'
import { computeSequenceFrame, type Sequence } from '../../engine/sequence'
import type { AnimSpec } from '../../engine/spec'
import type { ViewerController } from '../controller'

export interface FrameCtx {
  get: () => Frame
  spec: AnimSpec
  hideLabels: boolean
  /** rangkaian yang diputar (kosong = animasi satu huruf) */
  seq: Sequence | null
  /** memaksa tampilan potongan/utuh, mengabaikan pilihan pengguna */
  cut: boolean | null
}

const Ctx = createContext<FrameCtx | null>(null)
export const useFrameCtx = () => useContext(Ctx)!

export type HoverFn = (h: { text: string; point: [number, number, number] } | null) => void

/** Menghitung frame sekali per nilai t dan membagikannya ke semua komponen scene. */
export function FrameProvider({ spec, seq = null, cut = null, controller, hideLabels, children }: { spec: AnimSpec; seq?: Sequence | null; cut?: boolean | null; controller: ViewerController; hideLabels: boolean; children: ReactNode }) {
  const cache = useRef<{ t: number; key: string; frame: Frame } | null>(null)
  const value = useMemo<FrameCtx>(
    () => ({
      spec,
      seq,
      cut,
      hideLabels,
      get: () => {
        const key = seq?.key ?? spec.key
        const t = controller.timeline.state.t
        const c = cache.current
        if (c && c.t === t && c.key === key) return c.frame
        const frame = seq ? computeSequenceFrame(seq, t) : computeFrame(spec, t)
        cache.current = { t, key, frame }
        return frame
      },
    }),
    [spec, seq, cut, controller, hideLabels],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
