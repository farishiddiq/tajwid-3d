import { CaretUp, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

/** Titik jatuh = jarak geser + momentum (px/ms × 200 ms); lewat sepertiga tinggi lembar berarti ditutup. */
export function tutupSetelahGeser(dy: number, kecepatan: number, tinggi: number) {
  return dy + kecepatan * 200 > tinggi / 3
}

interface Props {
  /** judul lembar (dan label tombol pembuka bila `tombol` tidak diisi) */
  judul: ReactNode
  /** label tombol pembuka; false = halaman menyediakan pembukanya sendiri lewat `intip` */
  tombol?: ReactNode | false
  /** pilihan yang tetap terlihat saat lembar tertutup */
  intip?: (buka: () => void) => ReactNode
  /** lembar menutup sendiri saat nilai ini berubah, supaya animasinya terlihat */
  tutupSaat?: unknown
  className?: string
  children: ReactNode
}

/**
 * Panel materi. Di desktop ia panel samping biasa; di HP hanya baris cuplikannya yang terlihat,
 * isinya naik sebagai lembar geser supaya halaman tetap satu layar.
 */
export default function Lembar({ judul, tombol, intip, tutupSaat, className = 'side card', children }: Props) {
  const [buka, setBuka] = useState(false)
  const { pathname } = useLocation()
  const isi = useRef<HTMLDivElement>(null)
  const geser = useRef<{ y: number; lastY: number; lastT: number; v: number } | null>(null)

  useEffect(() => setBuka(false), [pathname, tutupSaat])
  useEffect(() => {
    if (!buka) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBuka(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [buka])

  const mulai = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    geser.current = { y: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0 }
  }
  const gerak = (e: PointerEvent<HTMLDivElement>) => {
    const g = geser.current
    if (!g || !isi.current) return
    g.v = (e.clientY - g.lastY) / Math.max(1, e.timeStamp - g.lastT)
    g.lastY = e.clientY
    g.lastT = e.timeStamp
    const dy = e.clientY - g.y
    isi.current.style.transition = 'none'
    // ke atas sudah mentok: ikut sedikit saja
    isi.current.style.transform = `translateY(${dy > 0 ? dy : dy / 6}px)`
  }
  const lepas = (e: PointerEvent<HTMLDivElement>) => {
    const g = geser.current
    const el = isi.current
    geser.current = null
    if (!g || !el) return
    el.style.transition = ''
    el.style.transform = ''
    if (tutupSetelahGeser(e.clientY - g.y, g.v, el.offsetHeight)) setBuka(false)
  }

  return (
    <aside className={`${className} lembar${buka ? ' lembar--buka' : ''}`}>
      <div className="lembar__intip">
        {intip?.(() => setBuka(true))}
        {tombol !== false && (
          <button className="lembar__tombol" onClick={() => setBuka(true)} aria-expanded={buka}>
            <span>{tombol ?? judul}</span>
            <CaretUp />
          </button>
        )}
      </div>
      <div className="lembar__tirai" aria-hidden onClick={() => setBuka(false)} />
      <div className="lembar__isi" ref={isi}>
        <div className="lembar__kepala" onPointerDown={mulai} onPointerMove={gerak} onPointerUp={lepas} onPointerCancel={lepas}>
          <strong>{judul}</strong>
          <button className="btn btn--icon btn--ghost" onClick={() => setBuka(false)} aria-label="Tutup">
            <X />
          </button>
        </div>
        <div className="lembar__gulir">{children}</div>
      </div>
    </aside>
  )
}
