import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import Lembar from '../components/Lembar'
import { Link, useParams } from 'react-router-dom'
import { Ar, Bidi, Kepala, ReportButton } from '../components/common'
import { getLetter } from '../content'
import { getHukum, hukumList, isHukum, KELOMPOK } from '../content/hukum'
import { contohOf, namaRef } from '../content/kurikulum'
import { buildSequence } from '../engine/sequence'
import { buildSpec } from '../engine/spec'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

const FALLBACK = buildSpec('hamzah')

export default function HukumPage() {
  const { id = '' } = useParams()
  const h = getHukum(isHukum(id) ? id : 'izhar_halqi')
  const contoh = contohOf(h.id)
  const [i, setI] = useState(0)
  useEffect(() => setI(0), [h])
  const c = contoh[i] ?? contoh[0]
  const seq = useMemo(() => buildSequence(c.arab, { focus: c.rule }), [c])
  const controller = useMemo(() => new ViewerController(), [])
  return (
    <div className="page ws ws--hukum">
      <Kepala jenis="hukum" base="/hukum" id={h.id} items={hukumList.map((x) => ({ id: x.id, label: x.nama }))} />
      <nav className="rail rail--list" aria-label="Daftar hukum">
        {KELOMPOK.map((k) => (
          <div key={k.id} className="hk">
            <div className="rail__h">{k.nama}</div>
            {hukumList
              .filter((x) => x.kelompok === k.id)
              .map((x) => (
                <Link key={x.id} to={`/hukum/${x.id}`} className={`hk__item${x.id === h.id ? ' hk__item--on' : ''}`} aria-current={x.id === h.id}>
                  <i className="dotc" style={{ background: x.warna }} /> {x.nama}
                </Link>
              ))}
          </div>
        ))}
      </nav>
      <section className="ws__main">
        <Viewer spec={FALLBACK} seq={seq} controller={controller} autoPlay keyboard />
        <div className="contoh" role="group" aria-label="Contoh ayat">
          {contoh.map((x, k) => (
            <button key={x.arab + x.ref} className={`harakat__btn${k === i ? ' harakat__btn--on' : ''}`} onClick={() => (k === i ? controller.timeline.restart() : setI(k))} title={namaRef(x.ref)}>
              <Ar>{x.arab}</Ar>
            </button>
          ))}
        </div>
      </section>
      <Lembar
        judul={h.nama}
        tombol="Cara membaca & yang keliru"
        intip={() => (
          <Link className="btn lembar__aksi" to={`/latihan?hukum=${h.id}`}>
            Latih
          </Link>
        )}
      >
        <div className="judul" style={{ '--titik': h.warna } as CSSProperties}>
          <span className="eyebrow">{KELOMPOK.find((k) => k.id === h.kelompok)!.nama}</span>
          <h2>
            <span className="judul__nama">{h.nama}</span> <Ar className="ar--md">{h.arab}</Ar>
          </h2>
        </div>
        <div className="side__body">
          <p>
            <Bidi text={`${h.arti} ${h.ringkas}`} />
          </p>
          {h.harakat && (
            <p>
              Panjang: <strong className="num">{h.harakat} harakat</strong>
            </p>
          )}
          {h.huruf.length > 0 && (
            <p>
              Hurufnya: <Ar className="ar--md">{h.huruf.map((x) => getLetter(x)?.char).join(' ')}</Ar>
            </p>
          )}
          <div>
            <h3>Cara membacanya</h3>
            <ul className="list">
              {h.cara.map((x) => (
                <li key={x}>
                  <Bidi text={x} />
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Yang sering keliru</h3>
            <ul className="list">
              {h.keliru.map((x) => (
                <li key={x}>
                  <Bidi text={x} />
                </li>
              ))}
            </ul>
          </div>
          {h.catatan && (
            <p className="note">
              <Bidi text={h.catatan} />
            </p>
          )}
          <p className="muted small">Contoh yang diputar: {namaRef(c.ref)}</p>
        </div>
        <div className="side__foot">
          <Link className="btn" to={`/latihan?hukum=${h.id}`}>
            Latih hukum ini
          </Link>
          <ReportButton context={`Hukum ${h.nama}`} />
        </div>
      </Lembar>
    </div>
  )
}
