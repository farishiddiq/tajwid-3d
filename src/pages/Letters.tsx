import { ArrowLeft, ArrowRight, ArrowsLeftRight, Check } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import Lembar from '../components/Lembar'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Ar, Kepala, LetterGrid, ReportButton, Tabs } from '../components/common'
import {
  getArea, getLetter, getMakhraj, HARAKAT, harakatText, lettersOfMakhraj, neighbours, sifatOfLetter, letters, type Harakat, type Variant,
} from '../content'
import { buildSequence } from '../engine/sequence'
import { buildSpec } from '../engine/spec'
import { useApp } from '../store'
import { ViewerController } from '../viewer/controller'
import Viewer from '../viewer/Viewer'

export function LettersIndex() {
  const learned = useApp((s) => s.learned.length)
  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div className="judul">
          <span className="eyebrow">28 huruf + 3 huruf mad</span>
          <h1>Huruf hijaiyah</h1>
        </div>
        <p className="muted">
          klik untuk membuka kartu · M1–M17 = nomor makhraj · dipelajari {learned}/{letters.length}
        </p>
      </div>
      <div className="page__fill">
        <LetterGrid />
      </div>
    </div>
  )
}

type InfoTab = 'makhraj' | 'sifat' | 'salah' | 'mirip'

export function LetterPage() {
  const { id = 'ba' } = useParams()
  const letter = getLetter(id)
  const navigate = useNavigate()
  const [harakat, setHarakat] = useState<Harakat>('sukun')
  const [variant, setVariant] = useState<Variant | undefined>(undefined)
  const [tab, setTab] = useState<InfoTab>('makhraj')
  const controller = useMemo(() => new ViewerController(), [])
  const learned = useApp((s) => s.learned.includes(id))
  const toggleLearned = useApp((s) => s.toggleLearned)
  const markLearned = useApp((s) => s.markLearned)
  const showTranslit = useApp((s) => s.showTranslit)

  useEffect(() => {
    setHarakat('sukun')
    setVariant(undefined)
  }, [id])

  // tandai otomatis setelah animasi ditonton sampai selesai
  useEffect(() => controller.timeline.onEnd(() => markLearned(id)), [controller, id, markLearned])

  const { prev, next } = neighbours(id)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return
      if (e.key === 'ArrowRight' && next) navigate(`/huruf/${next.id}`)
      if (e.key === 'ArrowLeft' && prev) navigate(`/huruf/${prev.id}`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next, navigate])

  const spec = useMemo(() => (letter ? buildSpec(letter.id, { variant }) : null), [letter, variant])
  // selain sukun, bacaan diputar sebagai suku kata sungguhan: konsonan → vokal
  const seq = useMemo(() => (letter && !letter.mad && harakat !== 'sukun' ? buildSequence(harakatText(letter, harakat), { waqf: false }) : null), [letter, harakat])

  if (!letter || !spec) return <p>Huruf tidak ditemukan. <Link to="/huruf">Kembali</Link></p>

  const mk = getMakhraj(letter.makhraj)!
  const area = getArea(mk.area)!
  const sifat = sifatOfLetter(letter.id)
  const sameMakhraj = lettersOfMakhraj(letter.makhraj).filter((l) => l.id !== letter.id)
  const ghunnah = letter.id === 'nun' || letter.id === 'mim'
  const harakatList = letter.mad ? HARAKAT.slice(0, 1) : HARAKAT
  const hasVariant = letter.id === 'ra' || letter.id === 'lam' || letter.id === 'alif_mad'

  return (
    <div className="page ws ws--letter">
      <Kepala jenis="huruf" base="/huruf" id={letter.id} items={letters.map((l) => ({ id: l.id, label: `${l.char} — ${l.name}` }))} />
      <aside className="rail" aria-label="Pilih huruf">
        <div className="rail__h">Pilih huruf</div>
        <LetterGrid size="mini" cols={4} activeId={letter.id} />
      </aside>

      <section className="ws__main">
        <Viewer spec={spec} seq={seq} controller={controller} autoPlay keyboard />
        <div className="harakat" role="group" aria-label="Pilih bacaan">
          {harakatList.map((h) => (
            <button
              key={h.id}
              className={`harakat__btn${harakat === h.id ? ' harakat__btn--on' : ''}`}
              onClick={() => {
                if (h.id === harakat) controller.timeline.restart()
                else setHarakat(h.id)
              }}
              aria-pressed={harakat === h.id}
              title={letter.mad ? 'Bacaan mad' : h.label}
            >
              <Ar>{harakatText(letter, h.id)}</Ar>
              <span>{letter.mad ? 'Mad' : h.label.split(' ')[0]}</span>
            </button>
          ))}
          {hasVariant && !seq && (
            <div className="variant" role="group" aria-label="Tebal atau tipis">
              <span className="muted small">{letter.id === 'lam' ? 'Lam jalalah' : letter.id === 'alif_mad' ? 'Alif' : 'Ra'}</span>
              {(
                [
                  [undefined, letter.id === 'ra' ? 'Tes' : 'Default'],
                  ['tafkhim', 'Tebal'],
                  ['tarqiq', 'Tipis'],
                ] as [Variant | undefined, string][]
              ).map(([v, label]) => (
                <button key={label} className={`chip${variant === v ? ' chip--on' : ''}`} onClick={() => setVariant(v)}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <Lembar
        judul={`${letter.char} ${letter.name}`}
        tombol={false}
        intip={(buka) => (
          <div className="lembar__baris">
            {(
              [
                ['makhraj', 'Makhraj'],
                ['sifat', `Sifat (${sifat.length})`],
                ['salah', 'Kesalahan'],
                ['mirip', 'Mirip'],
              ] as [InfoTab, string][]
            ).map(([t, label]) => (
              <button
                key={t}
                className="chip"
                onClick={() => {
                  setTab(t)
                  buka()
                }}
              >
                {label}
              </button>
            ))}
            <button className={`chip lembar__cek${learned ? ' chip--on' : ''}`} onClick={() => toggleLearned(letter.id)} aria-pressed={learned} aria-label="Tandai dipelajari">
              <Check size={16} weight="bold" />
            </button>
          </div>
        )}
      >
        <div className="letter__top">
          <Ar className="letter__char">{letter.char}</Ar>
          <div className="letter__meta">
            <h1>
              {letter.name} {showTranslit && <span className="muted">({letter.translit})</span>}
            </h1>
            <p className="muted small">
              Tes makhraj: <Ar className="ar--inline">{letter.test}</Ar>
            </p>
            <button className={`btn btn--sm${learned ? ' btn--on' : ' btn--ghost'}`} onClick={() => toggleLearned(letter.id)} aria-pressed={learned}>
              {learned ? (
                <>
                  <Check size={14} weight="bold" /> Dipelajari
                </>
              ) : (
                'Tandai dipelajari'
              )}
            </button>
          </div>
        </div>

        <Tabs
          small
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'makhraj', label: 'Makhraj' },
            { id: 'sifat', label: `Sifat (${sifat.length})` },
            { id: 'salah', label: 'Kesalahan' },
            { id: 'mirip', label: 'Mirip' },
          ]}
        />

        <div className="side__body">
          {tab === 'makhraj' && (
            <>
              <Link to={`/makhraj/${mk.id}`} className="pill">
                {mk.id}. {mk.name}
              </Link>
              <p className="muted small">
                {area.name} (<Ar className="ar--inline">{area.arabic}</Ar>) · <Ar className="ar--inline">{mk.arabic}</Ar>
              </p>
              <p>{mk.animation}</p>
              {ghunnah && (
                <p className="small">
                  Ghunnah keluar dari <Link to="/makhraj/17">Al-Khaisyum (rongga hidung)</Link>.
                </p>
              )}
              {sameMakhraj.length > 0 && (
                <div className="row-wrap">
                  <span className="muted small">Satu makhraj:</span>
                  {sameMakhraj.map((l) => (
                    <Link key={l.id} to={`/huruf/${l.id}`} className="pill">
                      <Ar className="ar--inline">{l.char}</Ar> {l.name}
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
          {tab === 'sifat' && (
            <ul className="sifat-chips">
              {sifat.map((s) => (
                <li key={s.id}>
                  <Link to={`/sifat/${s.id}`} className={`pill${s.group === 'single' ? ' pill--single' : ''}`} title={s.meaning}>
                    {s.name} <Ar className="ar--inline">{s.arabic}</Ar>
                  </Link>
                  <span className="muted small">
                    {s.meaning}
                    {s.condition ? ` — ${s.condition}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {tab === 'salah' && (
            <ul className="list">
              {letter.mistakes.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          {tab === 'mirip' && (
            <div className="confuse-list">
              {letter.confusedWith.map((cid) => {
                const c = getLetter(cid)!
                return (
                  <div key={cid} className="confuse">
                    <Link to={`/huruf/${cid}`} className="pill">
                      <Ar className="ar--inline">{c.char}</Ar> {c.name}
                    </Link>
                    <Link to={`/bandingkan?a=${letter.id}&b=${cid}`} className="btn btn--ghost btn--sm">
                      <ArrowsLeftRight size={14} /> Bandingkan
                    </Link>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="side__foot">
          <Link className="btn btn--ghost btn--sm" to={`/kuis?huruf=${letter.id}`}>
            Kuis
          </Link>
          <ReportButton context={`Huruf ${letter.name} (${letter.char})`} />
          <span className="spacer" />
          {prev && (
            <Link className="btn btn--ghost btn--sm letter__geser" to={`/huruf/${prev.id}`} title={`Sebelumnya: ${prev.name} (←)`}>
              <ArrowLeft size={14} /> <Ar className="ar--inline">{prev.char}</Ar>
            </Link>
          )}
          {next && (
            <Link className="btn btn--ghost btn--sm letter__geser" to={`/huruf/${next.id}`} title={`Berikutnya: ${next.name} (→)`}>
              <Ar className="ar--inline">{next.char}</Ar> <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </Lembar>
    </div>
  )
}
