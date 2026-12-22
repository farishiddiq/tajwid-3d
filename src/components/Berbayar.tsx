import { LockSimple } from '@phosphor-icons/react'

/** Penanda fitur suara yang belum dibuka. Hanya tulisan, tidak bisa ditekan. */
export default function Berbayar({ label = 'Suara' }: { label?: string }) {
  return (
    <span className="lock" aria-label={`${label}: berbayar, belum tersedia`}>
      <LockSimple size={13} weight="fill" /> {label} · Berbayar
    </span>
  )
}
