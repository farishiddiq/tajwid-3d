import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import BacaanWarna from '../components/BacaanWarna'
import { Bidi, Panah } from '../components/common'
import { letters } from '../content'
import { hukumList, KELOMPOK } from '../content/hukum'
import { kurikulum, pelajaranOf, surahList } from '../content/kurikulum'
import { useProgres } from '../content/progres'
import { buildSequence } from '../engine/sequence'
import { buildSpec } from '../engine/spec'
import { analyze } from '../tajwid/analyze'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

/** urutan masuk: tiap blok menyusul sedikit sesudah blok sebelumnya */
const ke = (i: number) => ({ '--i': i }) as CSSProperties

/** Kartu berlapis: bingkai luar + inti, seluruhnya bisa ditekan. */
function Petak({ to, judul, ket, i, kelas, children }: { to: string; judul: string; ket: string; i: number; kelas: string; children?: ReactNode }) {
  return (
    <Link to={to} className={`bezel petak rise ${kelas}`} style={ke(i)}>
      <div className="bezel__core petak__core">
        <span className="petak__kepala">
          <span>
            <strong>{judul}</strong>
            <span className="petak__ket">{ket}</span>
          </span>
          <Panah />
        </span>
        {children}
      </div>
    </Link>
  )
}

const HURUF = letters.filter((l) => !l.mad)
/** urut tempat keluar: tenggorokan lebih dulu */
const DARI_DALAM = [...HURUF].sort((a, b) => a.makhraj - b.makhraj).slice(0, 6)
/** satu warna per kelompok hukum */
const WARNA = KELOMPOK.map((k) => hukumList.find((h) => h.kelompok === k.id)!.warna)

export default function Home() {
  const p = useProgres()
  const controller = useMemo(() => new ViewerController(), [])
  const demo = useMemo(() => ({ seq: buildSequence('مِن شَرِّ مَا خَلَقَ'), spec: buildSpec('hamzah') }), [])
  const contoh = useMemo(() => analyze(surahList.find((s) => s.no === 113)!.ayat[3]), [])
  return (
    <div className="page ws ws--home">
      <section className="home__intro">
        <header className="home__head rise" style={ke(0)}>
          <span className="eyebrow">Riwayat Hafs 'an 'Ashim</span>
          <h1>
            Belajar tajwid dengan melihat <span>gerak lidah, bibir, dan udara</span>
          </h1>
        </header>

        <div className="bezel hero rise" style={ke(1)}>
          <div className="bezel__core hero__core">
            {p.berikut ? (
              <>
                <span className="hero__meta num">
                  <span>
                    {p.jumlah === 0 ? 'Mulai dari sini' : `${p.jumlah} dari ${p.total} pelajaran selesai`} · {p.tingkat.nama}
                  </span>
                </span>
                <strong className="hero__judul">
                  <Bidi text={p.berikut.judul} />
                </strong>
                <span className="hero__ket">
                  <Bidi text={p.berikut.tujuan} />
                </span>
                <Link className="cta" to={`/belajar/${p.berikut.id}`}>
                  {p.jumlah === 0 ? 'Mulai belajar' : 'Lanjutkan'}
                  <Panah />
                </Link>
              </>
            ) : (
              <>
                <strong className="hero__judul">Semua {p.total} pelajaran selesai</strong>
                <Link className="cta" to="/latihan">
                  Jaga hafalan dengan latihan ulang
                  <Panah />
                </Link>
              </>
            )}
          </div>
        </div>

        <Link to="/belajar" className="bezel jalurmini rise" style={ke(2)} aria-label={`Buka jalur belajar, ${p.jumlah} dari ${p.total} pelajaran selesai`}>
          <span className="bezel__core jalurmini__core" style={{ gridTemplateColumns: kurikulum.map((t) => `minmax(max-content, ${pelajaranOf(t).length}fr)`).join(' ') }}>
            {kurikulum.map((t) => {
              const l = pelajaranOf(t)
              const n = l.filter((x) => p.selesai(x.id)).length
              return (
                <span key={t.id} className={`jalurmini__tingkat${p.berikut && t === p.tingkat ? ' jalurmini__tingkat--kini' : ''}`}>
                  <span className="jalurmini__nama">
                    <strong>{t.nama}</strong>
                    <span className="num">
                      {n}/{l.length}
                    </span>
                  </span>
                  <span className="jalurmini__bar">
                    <span style={{ transform: `scaleX(${n / l.length})` }} />
                  </span>
                </span>
              )
            })}
          </span>
        </Link>

        <nav className="bento" aria-label="Materi lain">
          <Petak to="/ayat" judul="Ayat interaktif" ket="Ketuk kata, lihat hukum dan geraknya" i={3} kelas="petak--ayat">
            <div className="petak__ayat" aria-hidden>
              <BacaanWarna analysis={contoh} />
            </div>
          </Petak>
          <Petak to="/hukum" judul="Hukum tajwid" ket={`${hukumList.length} hukum dengan contoh ayat`} i={4} kelas="petak--hukum">
            <span className="petak__warna" aria-hidden>
              {WARNA.map((w) => (
                <i key={w} style={{ background: w }} />
              ))}
            </span>
          </Petak>
          <Petak to="/huruf" judul="Huruf dan makhraj" ket={`${HURUF.length} huruf dari 17 tempat keluar`} i={5} kelas="petak--huruf">
            <span className="petak__huruf" lang="ar" dir="rtl" aria-hidden>
              {DARI_DALAM.map((l) => (
                <span key={l.id}>{l.char}</span>
              ))}
            </span>
          </Petak>
          <Petak to="/latihan" judul="Latihan" ket={p.jatuhTempo.length ? `${p.jatuhTempo.length} pelajaran perlu diulang hari ini` : 'Mengulang materi yang mulai lupa'} i={6} kelas="petak--latihan" />
        </nav>
      </section>
      <section className="ws__main home__stage">
        <Viewer spec={demo.spec} seq={demo.seq} controller={controller} autoPlay compact voice={false} />
      </section>
    </div>
  )
}
