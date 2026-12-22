import { ArrowUpRight, Check, LockSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bidi, Tabs } from '../components/common'
import { kurikulum, pelajaranOf } from '../content/kurikulum'
import { useProgres } from '../content/progres'

export default function BelajarPage() {
  const p = useProgres()
  const [tab, setTab] = useState(p.tingkat.id)
  const t = kurikulum.find((x) => x.id === tab)!
  const list = pelajaranOf(t)
  const lulus = list.filter((x) => p.selesai(x.id)).length
  // di HP hanya satu unit yang tampil: yang dipilih, atau yang berisi pelajaran berikutnya
  const [pilihUnit, setPilihUnit] = useState<string | null>(null)
  const unit = t.unit.find((u) => u.id === pilihUnit) ?? t.unit.find((u) => u.pelajaran.some((x) => x.id === p.berikut?.id)) ?? t.unit[0]
  return (
    <div className="page page--jalur">
      <div className="page__head page__head--row">
        <div className="judul">
          <span className="eyebrow">
            {kurikulum.length} tingkat · {p.total} pelajaran
          </span>
          <h1>Jalur belajar</h1>
        </div>
        <Tabs value={tab} onChange={setTab} tabs={kurikulum.map((x) => ({ id: x.id, label: x.nama }))} />
        <span className="muted small num">
          {p.jumlah} dari {p.total} pelajaran selesai
        </span>
        {p.jatuhTempo.length > 0 && (
          <Link className="btn btn--ghost btn--sm" to="/latihan">
            {p.jatuhTempo.length} pelajaran perlu diulang
          </Link>
        )}
      </div>
      <div className="jalur card">
        <div className="jalur__head">
          <div>
            <h2>{t.nama}</h2>
            <p>{t.ringkas}</p>
          </div>
          <span className="jalur__skor num">
            {lulus}/{list.length}
          </span>
          {lulus < list.length && (
            <Link className="btn btn--ghost" to={`/belajar/tes/${t.id}`}>
              Sudah bisa? Ambil tes tingkat
            </Link>
          )}
        </div>
        <div className="unit-pilih hanya-hp" role="group" aria-label="Pilih unit">
          {t.unit.map((u) => (
            <button key={u.id} className={`chip${u.id === unit.id ? ' chip--on' : ''}`} onClick={() => setPilihUnit(u.id)} aria-pressed={u.id === unit.id}>
              {u.nama}
            </button>
          ))}
        </div>
        <div className="jalur__scroll"><div className="jalur__units">
          {t.unit.map((u) => (
            <section key={u.id} className={`unit${u.id === unit.id ? ' unit--kini' : ''}`}>
              <h3>{u.nama}</h3>
              <ol>
                {u.pelajaran.map((x) => {
                  const done = p.selesai(x.id)
                  const open = p.terbuka(x.id)
                  const now = p.berikut?.id === x.id
                  const isi = (
                    <>
                      <span className="node__dot">{done ? <Check size={13} weight="bold" /> : open ? <ArrowUpRight size={13} /> : <LockSimple size={13} />}</span>
                      <span className="node__isi">
                        <strong>
                          <Bidi text={x.judul} />
                        </strong>
                        <span>
                          <Bidi text={x.tujuan} />
                        </span>
                      </span>
                    </>
                  )
                  const cls = `node${done ? ' node--done' : ''}${now ? ' node--now' : ''}${open ? '' : ' node--lock'}`
                  return (
                    <li key={x.id}>
                      {open ? (
                        <Link className={cls} to={`/belajar/${x.id}`}>
                          {isi}
                        </Link>
                      ) : (
                        <span className={cls} title="Selesaikan pelajaran sebelumnya dulu">
                          {isi}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div></div>
      </div>
    </div>
  )
}
