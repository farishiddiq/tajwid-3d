// Label HTML yang menempel pada titik 3D. Elemennya dibuat langsung (bukan root React kedua seperti Html milik drei),
// jadi aman dilepas saat pindah halaman.
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type MutableRefObject } from 'react'
import * as THREE from 'three'

const v = new THREE.Vector3()
const WAVE = '<svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true"><polyline points="0,5 3,1 6,9 9,1 12,9 15,1 18,9 22,5" fill="none" stroke="currentColor" stroke-width="2"/></svg>'

interface Props {
  text: string
  className: string
  position?: [number, number, number]
  /** elemen label, untuk mengatur opacity per frame */
  el?: MutableRefObject<HTMLElement | null>
  /** mulai tersembunyi; tampil lewat el */
  hidden?: boolean
  wave?: boolean
  onClick?: () => void
  title?: string
  z?: number
}

export default function Label({ text, className, position, el, hidden, wave, onClick, title, z = 10 }: Props) {
  const parent = useThree((s) => s.gl.domElement.parentElement)
  const anchor = useRef<THREE.Group>(null)
  const node = useRef<HTMLElement | null>(null)
  /** setengah lebar label (px), diukur hanya saat ukurannya berubah */
  const half = useRef(0)
  const click = useRef(onClick)
  click.current = onClick
  const isButton = !!onClick

  useLayoutEffect(() => {
    if (!parent) return
    const n = document.createElement(isButton ? 'button' : 'div')
    n.style.cssText = `position:absolute;left:0;top:0;z-index:${z};will-change:transform;${isButton ? '' : 'pointer-events:none;max-width:calc(100% - 16px);'}${hidden ? 'opacity:0;' : ''}`
    const handler = () => click.current?.()
    if (isButton) n.addEventListener('click', handler)
    parent.appendChild(n)
    node.current = n
    if (el) el.current = n
    const ro = new ResizeObserver(() => (half.current = n.offsetWidth / 2))
    ro.observe(n)
    return () => {
      ro.disconnect()
      n.removeEventListener('click', handler)
      n.remove()
      node.current = null
      if (el) el.current = null
    }
  }, [parent, isButton, hidden, z, el])

  useLayoutEffect(() => {
    const n = node.current
    if (!n) return
    n.className = className
    n.textContent = text
    if (wave) n.insertAdjacentHTML('afterbegin', WAVE)
    if (title) n.setAttribute('aria-label', title)
  }, [text, className, wave, title, parent, isButton, hidden, z, el])

  useFrame(({ camera, size }) => {
    if (!anchor.current || !node.current) return
    v.setFromMatrixPosition(anchor.current.matrixWorld).project(camera)
    let x = ((v.x + 1) * size.width) / 2
    // label teks digeser agar tidak terpotong tepi kanvas; penanda tetap tepat di titiknya
    const edge = half.current + 8
    if (!isButton && x > 0 && x < size.width) x = Math.max(edge, Math.min(size.width - edge, x))
    node.current.style.transform = `translate(-50%, -50%) translate(${x}px, ${((1 - v.y) * size.height) / 2}px)`
  })
  return <group ref={anchor} position={position} />
}
