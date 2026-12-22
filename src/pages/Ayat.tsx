import { CaretLeft, CaretRight, Play } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import Lembar from '../components/Lembar'
import { Link, useNavigate, useParams } from 'react-router-dom'
import BacaanWarna from '../components/BacaanWarna'
import { Ar, Bidi, ReportButton } from '../components/common'
import { getHukum } from '../content/hukum'
import { surahList } from '../content/kurikulum'
import { buildSequence } from '../engine/sequence'
import { buildSpec } from '../engine/spec'
import { analyze } from '../tajwid/analyze'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

const FALLBACK = buildSpec('hamzah')

export default function AyatPage() {
  const { surah, ayat } = useParams()
  const navigate = useNavigate()
  const s = surahList.find((x) => x.no === Number(surah)) ?? surahList[0]
  const no = Math.min(s.ayat.length, Math.max(1, Number(ayat) || 1))
  const a = useMemo(() => analyze(s.ayat[no - 1]), [s, no])
  const [pilihan, setPilihan] = useState<{ kunci: string; kata: number } | null>(null)
  const kunci = `${s.no}:${no}`
  const kata = pilihan?.kunci === kunci ? pilihan.kata : null
  // hukum dihitung dari ayat utuh, lalu hanya kata terpilih yang diputar
  const seq = useMemo(() => (kata === null ? buildSequence(a) : buildSequence(a, { from: kata, to: kata })), [a, kata])
  const controller = useMemo(() => new ViewerController(), [])
  const hits = a.hits.filter((h) => kata === null || h.word === kata || (h.start < a.words[kata].end && h.end > a.words[kata].start))
  const unik = [...new Map(hits.map((h) => [kata === null ? h.rule : `${h.rule}${h.start}`, h])).values()]
  const pilih = (i: number) => (i === kata ? controller.timeline.restart() : setPilihan({ kunci, kata: i }))
  const pindah = (d: number) => navigate(`/ayat/${s.no}/${no + d}`)
  return (
    <div className="page ws ws--ayat">
      <div className="ayat__nav">
        <select value={s.no} onChange={(e) => navigate(`/ayat/${e.target.value}/1`)} aria-label="Pilih surah">
          {surahList.map((x) => (
            <option key={x.no} value={x.no}>
              {x.no}. {x.nama}
            </option>
          ))}
        </select>
        <button className="btn btn--ghost btn--icon btn--sm" onClick={() => pindah(-1)} disabled={no <= 1} aria-label="Ayat sebelumnya">
          <CaretLeft />
        </button>
        <span className="num small">
          Ayat {no}/{s.ayat.length}
        </span>
        <button className="btn btn--ghost btn--icon btn--sm" onClick={() => pindah(1)} disabled={no >= s.ayat.length} aria-label="Ayat berikutnya">
          <CaretRight />
        </button>
        <button className="btn btn--sm" onClick={() => (kata === null ? controller.timeline.restart() : setPilihan(null))}>
          <Play size={13} weight="fill" /> Satu ayat
        </button>
      </div>
      <section className="ws__main">
        <Viewer spec={FALLBACK} seq={seq} controller={controller} autoPlay keyboard title={`${s.nama} ayat ${no}`} />
      </section>
      <Lembar
        judul={`${s.nama} ayat ${no}`}
        tombol={`Hukum (${unik.length})`}
        intip={() => <BacaanWarna analysis={a} aktif={kata} nomor={no} onPilih={pilih} />}
      >
        <BacaanWarna analysis={a} aktif={kata} nomor={no} onPilih={pilih} />
        <div className="side__body">
          {kata === null ? (
            <p className="muted small">Ketuk satu kata untuk melihat hukum dan alasannya. Hukum dalam ayat ini:</p>
          ) : (
            <p>
              <Ar className="ar--md">{a.text.slice(a.words[kata].start, a.words[kata].end)}</Ar>
            </p>
          )}
          {unik.length === 0 && <p>Kata ini dibaca biasa, tanpa hukum khusus.</p>}
          <ul className="hits">
            {unik.map((h) => {
              const x = getHukum(h.rule)
              return (
                <li key={h.rule + h.start}>
                  <i className="dotc" style={{ background: x.warna }} />
                  <span>
                    <Link to={`/hukum/${h.rule}`}>{x.nama}</Link>
                    {kata !== null && (
                      <span className="hits__why">
                        <Bidi text={h.why} />
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="side__foot">
          <span className="muted small">Teks: Tanzil Project, rasm Uthmani</span>
          <ReportButton context={`${s.nama} ayat ${no}`} />
        </div>
      </Lembar>
    </div>
  )
}
