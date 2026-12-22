import { BookOpen, CornersOut, House, Path, Presentation, Question, SquaresFour, Target } from '@phosphor-icons/react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { config } from '../content'
import { useApp } from '../store'

// `o` = urutan di menu HP, yang dikelompokkan lewat GRUP
const NAV = [
  { to: '/', label: 'Beranda', o: 0, hp: true },
  { to: '/belajar', label: 'Belajar', o: 2 },
  { to: '/ayat', label: 'Ayat', o: 5 },
  { to: '/hukum', label: 'Hukum', o: 5 },
  { to: '/huruf', label: 'Huruf', o: 5 },
  { to: '/makhraj', label: 'Makhraj', o: 5 },
  { to: '/sifat', label: 'Sifat', o: 5 },
  { to: '/bandingkan', label: 'Bandingkan', o: 7 },
  { to: '/tafkhim', label: 'Tebal & tipis', o: 7 },
  { to: '/latihan', label: 'Latihan', o: 3 },
  { to: '/tentang', label: 'Tentang', o: 9 },
]

const GRUP = [
  { label: 'Belajar', o: 1 },
  { label: 'Materi', o: 4 },
  { label: 'Alat', o: 6 },
  { label: 'Lainnya', o: 8 },
]

// bar tab HP; materi lainnya ada di lembar "Materi"
const TAB = [
  { to: '/', label: 'Beranda', Ikon: House },
  { to: '/belajar', label: 'Belajar', Ikon: Path },
  { to: '/latihan', label: 'Latihan', Ikon: Target },
]

export const SHORTCUTS: [string, string][] = [
  ['Spasi', 'Putar / jeda'],
  ['Enter', 'Ulang dari awal'],
  ['1 / 2 / 3', 'Kecepatan 0.25x / 0.5x / 1x'],
  [', / .', 'Fase sebelumnya / berikutnya'],
  ['L', 'Loop'],
  ['← / →', 'Huruf atau kartu sebelumnya / berikutnya'],
  ['V', 'Ganti sudut kamera'],
  ['C', 'Reset kamera'],
  ['T', 'Kulit transparan / tampil'],
  ['P', 'Mode guru (presentasi)'],
  ['F', 'Layar penuh'],
  ['?', 'Daftar pintasan'],
]

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.().catch(() => undefined)
}

export default function Layout() {
  const presentation = useApp((s) => s.presentation)
  const setPresentation = useApp((s) => s.setPresentation)
  const [help, setHelp] = useState(false)
  const [menu, setMenu] = useState(false)
  const loc = useLocation()

  useEffect(() => {
    setMenu(false)
  }, [loc.pathname])
  useEffect(() => {
    document.body.classList.toggle('presentation', presentation)
  }, [presentation])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'p' || e.key === 'P') setPresentation(!useApp.getState().presentation)
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen()
      else if (e.key === '?') setHelp((h) => !h)
      else if (e.key === 'Escape') {
        setHelp(false)
        if (useApp.getState().presentation && !document.fullscreenElement) setPresentation(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPresentation])

  return (
    <div className="app">
      <a className="skip" href="#main">
        Lompat ke konten
      </a>
      <header className="header">
        <Link to="/" className="brand" aria-label="Tajwid 3D — beranda">
          <span className="brand__mark" lang="ar">
            ت
          </span>
          <span>
            Tajwid <b>3D</b>
          </span>
        </Link>
        <button className="header__menu btn btn--ghost" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="nav">
          <span className="burger" aria-hidden>
            <i />
            <i />
          </span>
          Menu
        </button>
        {menu && <button className="nav__tirai" aria-label="Tutup menu" onClick={() => setMenu(false)} />}
        <nav id="nav" className={`nav${menu ? ' nav--open' : ''}`} aria-label="Navigasi utama">
          {NAV.map((n, i) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} style={{ '--i': i, '--o': n.o } as CSSProperties} className={({ isActive }) => `nav__link${n.hp ? ' nav__link--hp' : ''}${TAB.some((t) => t.to === n.to) ? ' nav__link--tab' : ''}${isActive ? ' nav__link--on' : ''}`}>
              {n.label}
            </NavLink>
          ))}
          {GRUP.map((g) => (
            <span key={g.label} className="nav__grup" style={{ '--o': g.o } as CSSProperties} aria-hidden>
              {g.label}
            </span>
          ))}
          <div className="nav__alat">
            <button className="chip" onClick={toggleFullscreen}>
              <CornersOut /> Layar penuh
            </button>
            {config.contentStatus === 'draft' && (
              <Link to="/tentang" className="draft">
                Draf
              </Link>
            )}
          </div>
        </nav>
        <div className="header__tools">
          {config.contentStatus === 'draft' && (
            <Link to="/tentang" className="draft draft--header" title={`${config.contentStatusNote} Riwayat Hafs 'an 'Ashim · 17 makhraj menurut Imam Ibnul Jazari.`}>
              Draf
            </Link>
          )}
          <button className={`btn btn--ghost${presentation ? ' btn--on' : ''}`} onClick={() => setPresentation(!presentation)} aria-pressed={presentation} title="Mode guru / presentasi (P)">
            <Presentation /> {presentation ? 'Keluar mode guru' : 'Mode guru'}
          </button>
          <button className="btn btn--ghost btn--icon" onClick={toggleFullscreen} title="Layar penuh (F)" aria-label="Layar penuh">
            <CornersOut />
          </button>
          <button className="btn btn--ghost btn--icon btn--bantuan" onClick={() => setHelp(true)} title="Pintasan keyboard (?)" aria-label="Pintasan keyboard">
            <Question />
          </button>
        </div>
      </header>
      {presentation && (
        <div className="presbar">
          Mode guru aktif · <kbd>Spasi</kbd> putar · <kbd>←</kbd>
          <kbd>→</kbd> huruf · <kbd>1</kbd>
          <kbd>2</kbd>
          <kbd>3</kbd> kecepatan · <kbd>V</kbd> kamera · <kbd>Esc</kbd> keluar
        </div>
      )}
      <main id="main" className="main">
        <Outlet />
      </main>
      <nav className="tabbar" aria-label="Menu bawah">
        {TAB.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => `tabbar__item${isActive && !menu ? ' tabbar__item--on' : ''}`} onClick={() => setMenu(false)}>
            <t.Ikon size={22} weight={!menu && (t.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(t.to)) ? 'fill' : 'light'} />
            {t.label}
          </NavLink>
        ))}
        <button className={`tabbar__item${menu || !TAB.some((t) => (t.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(t.to))) ? ' tabbar__item--on' : ''}`} onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="nav">
          {menu ? <BookOpen size={22} weight="fill" /> : <SquaresFour size={22} />}
          Materi
        </button>
      </nav>
      {help && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Pintasan keyboard" onClick={() => setHelp(false)}>
          <div className="modal__box" onClick={(e) => e.stopPropagation()}>
            <h3>Pintasan keyboard</h3>
            <table className="keys">
              <tbody>
                {SHORTCUTS.map(([k, d]) => (
                  <tr key={k}>
                    <td>
                      <kbd>{k}</kbd>
                    </td>
                    <td>{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="modal__actions">
              <button className="btn" onClick={() => setHelp(false)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
