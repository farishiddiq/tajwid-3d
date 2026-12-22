import { Check, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { isHukum } from '../content/hukum'
import { buildSequence } from '../engine/sequence'
import type { Soal } from '../engine/soal'
import { buildSpec } from '../engine/spec'
import { useApp } from '../store'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'
import { Ar, Bidi, Panah } from './common'

function Sorotan({ arab, sorot }: { arab: string; sorot?: [number, number] }) {
  if (!sorot) return <>{arab}</>
  return (
    <>
      {arab.slice(0, sorot[0])}
      <span className="sorot">{arab.slice(...sorot)}</span>
      {arab.slice(sorot[1])}
    </>
  )
}

/** Menjalankan serangkaian soal; onSelesai menerima jumlah benar. */
export default function SoalRunner({ soal, onSelesai }: { soal: Soal[]; onSelesai: (benar: number) => void }) {
  const catat = useApp((s) => s.catatJawaban)
  const [i, setI] = useState(0)
  const [pilih, setPilih] = useState<string | null>(null)
  const [benar, setBenar] = useState(0)
  const controller = useMemo(() => new ViewerController(), [])
  const q = soal[i]
  const seq = useMemo(() => (q?.arab ? buildSequence(q.arab, { focus: isHukum(q.topik) ? q.topik : undefined }) : null), [q])
  const spec = useMemo(() => buildSpec(q?.huruf ?? 'hamzah'), [q])
  if (!q) return null
  const ok = pilih === q.jawab
  const visual = !!(q.huruf || seq)
  const jawab = (id: string) => {
    if (pilih) return
    setPilih(id)
    if (id === q.jawab) setBenar((b) => b + 1)
    catat(q.topik, id === q.jawab)
  }
  const lanjut = () => {
    if (i + 1 >= soal.length) return onSelesai(benar)
    setI(i + 1)
    setPilih(null)
  }
  return (
    <>
      <div className="langkah">
        <span className="langkah__bar" role="progressbar" aria-valuenow={i + 1} aria-valuemin={1} aria-valuemax={soal.length} aria-label="Kemajuan soal">
          <span style={{ transform: `scaleX(${(i + (pilih ? 1 : 0)) / soal.length})` }} />
        </span>
        <span className="muted small num">
          Soal {i + 1} dari {soal.length}
        </span>
      </div>
      <div className={`ws ${visual ? 'ws--quiz' : 'ws--quiz-solo'}`}>
        {visual && (
          <section className="ws__main">
            <Viewer spec={spec} seq={seq} controller={controller} autoPlay hideLabels={!pilih} compact voice={false} />
          </section>
        )}
        <section className="quiz__panel card" key={i}>
          <span className="eyebrow">{q.jenis}</span>
          <h2>
            <Bidi text={q.q} />
          </h2>
          {q.arab && (
            <Ar className="quiz__arab">
              <Sorotan arab={q.arab} sorot={q.sorot} />
            </Ar>
          )}
          <div className="quiz__options" role="group" aria-label="Pilihan jawaban">
            {q.opsi.map((o) => (
              <button key={o.id} className={`opt${pilih ? (o.id === q.jawab ? ' opt--right' : o.id === pilih ? ' opt--wrong' : '') : ''}`} onClick={() => jawab(o.id)} disabled={!!pilih}>
                {o.ar && <Ar className="opt__ar">{o.ar}</Ar>}
                {o.label && (
                  <span>
                    <Bidi text={o.label} />
                  </span>
                )}
                {pilih && o.id === q.jawab && (
                  <span className="opt__mark" aria-label="benar">
                    <Check weight="bold" />
                  </span>
                )}
                {pilih === o.id && !ok && (
                  <span className="opt__mark" aria-label="salah">
                    <X weight="bold" />
                  </span>
                )}
              </button>
            ))}
          </div>
          {pilih && (
            <div className={`feedback${ok ? ' feedback--ok' : ' feedback--no'}`} aria-live="polite">
              <span>
                <strong>{ok ? 'Benar.' : 'Belum tepat.'}</strong> <Bidi text={q.sebab} />
              </span>
              <div>
                <button className="btn btn--cta" onClick={lanjut} autoFocus>
                  {i + 1 >= soal.length ? 'Lihat hasil' : 'Soal berikutnya'}
                  <Panah />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
