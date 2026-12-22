import type { CSSProperties } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { getHukum } from '../content/hukum'
import { BEAT, stepAt, type Sequence } from '../engine/sequence'
import type { Timeline } from '../engine/timeline'
import { useTimelineState } from './useTimelineState'
import { Bidi } from '../components/common'

/** Papan bacaan di bawah model: teks dengan huruf aktif menyala, penjelasan, dan hitungan harakat. */
export default function ReadingBar({ seq, timeline, hideRule }: { seq: Sequence; timeline: Timeline; hideRule?: boolean }) {
  const { t } = useTimelineState(timeline)
  const { step } = stepAt(seq, t)
  const idle = step.kind === 'awal' || step.kind === 'akhir'
  const [a, b] = [Math.max(0, step.range[0] - seq.textStart), Math.max(0, step.range[1] - seq.textStart)]
  const rule = step.rule && !hideRule ? getHukum(step.rule.rule) : null
  const size = useMemo(() => {
    const n = seq.text.replace(/[ً-ٰٟۖ-ۭ]/g, '').length
    return n > 60 ? 'xs' : n > 34 ? 'sm' : n > 16 ? 'md' : 'lg'
  }, [seq.text])
  const teks = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const p = teks.current
    const aktif = p?.querySelector<HTMLElement>('span')
    if (!p || p.scrollHeight <= p.clientHeight) return
    p.scrollTop = aktif ? aktif.offsetTop - p.offsetTop - p.clientHeight / 2 + aktif.offsetHeight / 2 : 0
  }, [step])
  const beatPos = Math.min(step.beats, (t - step.start) / BEAT)
  return (
    <div className="reading">
      <p ref={teks} className={`reading__text reading__text--${size}`} lang="ar" dir="rtl">
        {idle ? (
          seq.text
        ) : (
          <>
            {seq.text.slice(0, a)}
            <span className={rule ? 'hw' : 'reading__on'} style={rule ? ({ '--hw': rule.warna } as CSSProperties) : undefined}>
              {seq.text.slice(a, b)}
            </span>
            {seq.text.slice(b)}
          </>
        )}
      </p>
      <div className="reading__info">
        <div className="reading__row">
          {!hideRule &&
            step.rules.map((r) => {
              const h = getHukum(r.rule)
              return (
                <span key={r.rule} className="reading__rule" style={{ borderColor: h.warna }}>
                  <i style={{ background: h.warna }} /> {h.nama}
                </span>
              )
            })}
          {!hideRule && step.beats > 0 && (
            <span className="beats" aria-label={`${step.beats} harakat`}>
              {Array.from({ length: step.beats }, (_, i) => (
                <span key={i} className="beats__cell">
                  <span style={{ transform: `scaleX(${Math.max(0, Math.min(1, beatPos - i))})`, background: rule?.warna }} />
                </span>
              ))}
              <b className="num">{Math.min(step.beats, Math.floor(beatPos) + 1)}</b>
              <span className="muted small">/ {step.beats} harakat</span>
            </span>
          )}
        </div>
        <p className="reading__cap" aria-live="off">
          <Bidi text={hideRule ? 'Perhatikan lidah, bibir, dan arah aliran udaranya.' : step.caption} />
        </p>
      </div>
    </div>
  )
}
