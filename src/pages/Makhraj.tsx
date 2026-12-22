import { ArrowRight, Info, Play } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import Lembar from '../components/Lembar'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Ar, Kepala, ReportButton } from '../components/common'
import { areas, getLetter, getMakhraj, lettersOfMakhraj, makhrajNote, makhrajOfArea, makhrajPoints } from '../content'
import { buildSpec } from '../engine/spec'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

export default function MakhrajPage() {
  const params = useParams()
  const navigate = useNavigate()
  const selectedId = params.id ? Number(params.id) : 1
  const mk = getMakhraj(selectedId) ?? makhrajPoints[0]
  const [letterId, setLetterId] = useState(mk.letters[0])
  const [queue, setQueue] = useState<string[] | null>(null)
  const controller = useMemo(() => new ViewerController(), [])
  const queueRef = useRef<string[] | null>(null)
  queueRef.current = queue
  const mkRef = useRef(mk)
  mkRef.current = mk

  const pending = useRef<string[] | null>(null)
  const startQueue = (ids: string[]) => {
    const [first, ...rest] = ids
    setLetterId(first)
    setQueue(rest)
    setTimeout(() => controller.timeline.restart(), 300)
  }

  useEffect(() => {
    if (pending.current) {
      startQueue(pending.current)
      pending.current = null
      return
    }
    setLetterId(mk.letters[0])
    setQueue(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mk])

  // animasi berulang otomatis; berhenti berulang selama "putar semua" supaya bisa pindah huruf, lalu kembali ke pilihan semula
  const loopPref = useRef(true)
  const playingAll = queue !== null
  useEffect(() => {
    const tl = controller.timeline
    if (playingAll) {
      loopPref.current = tl.state.loop
      tl.setLoop(false)
    } else tl.setLoop(loopPref.current)
  }, [controller, playingAll])

  // "Putar semua huruf di area ini": huruf berikutnya diputar saat animasi selesai
  useEffect(
    () =>
      controller.timeline.onEnd(() => {
        const q = queueRef.current
        if (!q) return
        if (q.length === 0) {
          setQueue(null)
          setLetterId(mkRef.current.letters[0]) // kembali ke huruf makhraj yang sedang dibuka
          if (loopPref.current) setTimeout(() => controller.timeline.restart(), 450)
          return
        }
        const [nextId, ...rest] = q
        setQueue(rest.length ? rest : [])
        setLetterId(nextId)
        setTimeout(() => controller.timeline.restart(), 450)
      }),
    [controller],
  )

  const putar = (id: string) => {
    setQueue(null)
    setLetterId(id)
    setTimeout(() => controller.timeline.restart(), 0)
  }

  const letter = getLetter(letterId)!
  const spec = useMemo(() => buildSpec(letterId), [letterId])
  const markers = makhrajPoints.map((m) => ({ id: m.id, point: m.point, label: m.name, active: m.id === mk.id }))

  const playArea = (areaId: string) => {
    const ids = [...new Set(makhrajOfArea(areaId).flatMap((m) => m.letters))]
    const firstMk = makhrajOfArea(areaId)[0]
    if (firstMk.id !== mk.id) {
      pending.current = ids
      navigate(`/makhraj/${firstMk.id}`)
    } else startQueue(ids)
  }

  return (
    <div className="page ws ws--makhraj">
      <Kepala jenis="makhraj" base="/makhraj" id={String(mk.id)} items={makhrajPoints.map((m) => ({ id: m.id, label: `${m.id}. ${m.name}` }))} />
      <aside className="rail rail--list" aria-label="Daftar 17 makhraj">
        <div className="rail__h">
          5 area · 17 makhraj{' '}
          <span className="info" title={makhrajNote} aria-label={makhrajNote} tabIndex={0}>
            <Info size={13} />
          </span>
        </div>
        {areas.map((a) => (
          <section key={a.id} className={`area${a.id === mk.area ? ' area--on' : ''}`}>
            <div className="area__head" title={`${a.meaning} — ${a.description}`}>
              <h3>
                {a.name} <Ar className="ar--inline">{a.arabic}</Ar>
              </h3>
              <button className="chip chip--xs" onClick={() => playArea(a.id)} title="Putar semua huruf di area ini" aria-label={`Putar semua huruf area ${a.name}`}>
                <Play size={11} weight="fill" /> semua
              </button>
            </div>
            <ol className="points">
              {makhrajOfArea(a.id).map((m) => (
                <li key={m.id}>
                  <Link to={`/makhraj/${m.id}`} className={`point${m.id === mk.id ? ' point--on' : ''}`} aria-current={m.id === mk.id} title={m.name}>
                    <span className="point__n">{m.id}</span>
                    <span className="point__name">{m.name}</span>
                    <Ar className="point__letters">{m.letters.map((l) => getLetter(l)!.char).join(' ')}</Ar>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </aside>

      <section className="ws__main">
        <Viewer spec={spec} controller={controller} autoPlay keyboard markers={markers} onMarker={(id) => navigate(`/makhraj/${id}`)} title={queue ? `Memutar semua… (${queue.length} lagi)` : undefined} />
      </section>

      <Lembar
        judul={mk.name}
        tombol="Penjelasan"
        tutupSaat={playingAll}
        intip={() => (
          <div className="lembar__baris" role="group" aria-label="Huruf di makhraj ini">
            {lettersOfMakhraj(mk.id).map((l) => (
              <button key={l.id} className={`letterbtn${l.id === letterId ? ' letterbtn--on' : ''}`} onClick={() => putar(l.id)}>
                <Ar>{l.char}</Ar>
                <span>{l.name}</span>
              </button>
            ))}
          </div>
        )}
      >
        <div className="judul">
          <span className="eyebrow">
            Makhraj {mk.id} · {areas.find((a) => a.id === mk.area)?.name}
          </span>
          <h2 className="judul__nama">{mk.name}</h2>
        </div>
        <p>
          <Ar className="ar--md">{mk.arabic}</Ar>
        </p>
        <p>{mk.animation}</p>
        {/* di HP daftar area tidak tampil; tombolnya pindah ke sini */}
        <button className="btn btn--ghost hanya-hp" onClick={() => playArea(mk.area)}>
          <Play size={13} weight="fill" /> Putar semua huruf area {areas.find((a) => a.id === mk.area)?.name}
        </button>
        <div className="row-wrap">
          {lettersOfMakhraj(mk.id).map((l) => (
            <button
              key={l.id}
              className={`letterbtn${l.id === letterId ? ' letterbtn--on' : ''}`}
              onClick={() => putar(l.id)}
            >
              <Ar>{l.char}</Ar>
              <span>{l.name}</span>
            </button>
          ))}
        </div>
        <div className="side__foot">
          <Link className="btn btn--ghost btn--sm" to={`/huruf/${letterId}`}>
            Kartu {letter.name} <ArrowRight size={14} />
          </Link>
          <ReportButton context={`Makhraj ${mk.id}: ${mk.name}`} />
        </div>
      </Lembar>
    </div>
  )
}
