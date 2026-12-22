// Lapisan fenomena: napas, suara, dengung, titik makhraj. Semua membaca Frame yang sama,
// jadi berlaku untuk animasi satu huruf maupun rangkaian (kata/ayat).
import { QuadraticBezierLine } from '@react-three/drei'
import Label from './Label'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { FX } from '../../anatomy/palette'
import { palateYAt } from '../../anatomy/shapes'
import type { Stream } from '../../engine/frame'
import type { AnimSpec } from '../../engine/spec'
import { useFrameCtx } from './frameCtx'

/** Bunyi yang sedang aktif; memicu render ulang hanya saat bunyinya berganti. */
export function useActiveSpec(): AnimSpec {
  const { get } = useFrameCtx()
  const [spec, setSpec] = useState(() => get().spec)
  useFrame(() => {
    const n = get().spec
    if (n !== spec) setSpec(n)
  })
  return spec
}

// ---------- partikel ----------
const MAX = 260
function particleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uSize: { value: 0.17 }, uH: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aAlpha; attribute float aSize;
      varying vec3 vC; varying float vA; uniform float uSize; uniform float uH;
      void main(){ vC = aColor; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_PointSize = clamp(uSize * aSize * uH * projectionMatrix[1][1] * 0.5 / -mv.z, 1.0, 64.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float core = smoothstep(0.42, 0.12, d); float halo = pow(1.0 - d, 2.2);
        gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.62), vA * clamp(core + halo * 0.6, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  })
}

export function Breath() {
  const { get } = useFrameCtx()
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(MAX), 1))
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(MAX), 1))
    return g
  }, [])
  const mat = useMemo(particleMaterial, [])
  const colors = useMemo(() => ({ o: new THREE.Color(FX.breath), n: new THREE.Color('#12c08d'), j: new THREE.Color('#4aa8ff') }), [])
  useFrame(({ gl }) => {
    const f = get()
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const col = geo.getAttribute('aColor') as THREE.BufferAttribute
    const al = geo.getAttribute('aAlpha') as THREE.BufferAttribute
    const sz = geo.getAttribute('aSize') as THREE.BufferAttribute
    let i = 0
    const put = (p: { x: number; y: number; z: number; a: number }, c: THREE.Color, size: number) => {
      if (i >= MAX) return
      pos.setXYZ(i, p.x, p.y, p.z)
      col.setXYZ(i, c.r, c.g, c.b)
      al.setX(i, p.a)
      sz.setX(i, size * (0.75 + 0.5 * ((i * 0.618) % 1)))
      i++
    }
    for (const p of f.breath) put(p, p.n ? colors.n : colors.o, 1)
    for (const p of f.jet) put(p, colors.j, 0.7)
    for (const a of [pos, col, al, sz]) a.needsUpdate = true
    geo.setDrawRange(0, i)
    mat.uniforms.uH.value = gl.domElement.height
  })
  return <points geometry={geo} material={mat} renderOrder={1020} frustumCulled={false} />
}

// ---------- pita aliran ----------
const SEG = 90
function StreamRibbon({ pick, color, width }: { pick: 'oral' | 'nasal'; color: string; width: number }) {
  const { get } = useFrameCtx()
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3))
    const uv = new Float32Array((SEG + 1) * 2 * 2)
    const idx: number[] = []
    for (let i = 0; i <= SEG; i++) {
      uv.set([i / SEG, -1, i / SEG, 1], i * 4)
      if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(idx)
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTravel: { value: 0 }, uB: { value: 0 }, uA: { value: 0 }, uC: { value: 1 }, uColor: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec2 vUv2; void main(){ vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv2; uniform float uTravel,uB,uA,uC; uniform vec3 uColor;
        void main(){ float s = vUv2.x; float y = vUv2.y;
          float k = mix(uB, uA, smoothstep(uC - 0.012, uC + 0.012, s));
          float body = exp(-y*y*3.2);
          float c1 = fract((s - uTravel) * 7.0); float comet = smoothstep(0.0, 0.92, c1) * smoothstep(1.0, 0.93, c1);
          float c2 = fract((s - uTravel * 1.35) * 13.0 + y * 0.35); float fine = smoothstep(0.2, 0.9, c2) * smoothstep(1.0, 0.9, c2) * exp(-pow(abs(y) - 0.42, 2.0) * 26.0);
          float ends = smoothstep(0.0, 0.07, s) * smoothstep(1.0, 0.88, s);
          float a = k * ends * (body * (0.16 + 0.62 * comet) + 0.35 * fine);
          gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.45 * comet * body), clamp(a, 0.0, 0.85));
          #include <colorspace_fragment>
        }`,
    })
    return { geo: g, mat: m }
  }, [color])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const st: Stream | null = get()[pick]
    if (!ref.current) return
    ref.current.visible = !!st && Math.max(st.before, st.after) > 0.02
    if (!st || !ref.current.visible) return
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG
      const { p } = st.path.at(s)
      const a = st.path.at(Math.max(0, s - 0.02)).p
      const b = st.path.at(Math.min(1, s + 0.02)).p
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const nx = -(b[1] - a[1]) / L
      const ny = (b[0] - a[0]) / L
      // melebar setelah keluar dari bibir/hidung
      const w = width * (1 + 1.6 * Math.max(0, s - 0.86) / 0.14)
      pos.setXYZ(i * 2, p[0] - nx * w, p[1] - ny * w, 0.07)
      pos.setXYZ(i * 2 + 1, p[0] + nx * w, p[1] + ny * w, 0.07)
    }
    pos.needsUpdate = true
    mat.uniforms.uTravel.value = st.travel
    mat.uniforms.uB.value = st.before
    mat.uniforms.uA.value = st.after
    mat.uniforms.uC.value = st.sContact
  })
  return <mesh ref={ref} geometry={geo} material={mat} renderOrder={1010} frustumCulled={false} />
}

export function Streams() {
  return (
    <>
      <StreamRibbon pick="oral" color={FX.breath} width={0.15} />
      <StreamRibbon pick="nasal" color="#12c08d" width={0.2} />
    </>
  )
}

// ---------- gelombang suara ----------
export function Waves() {
  const { get } = useFrameCtx()
  const count = 14
  const geo = useMemo(() => new THREE.RingGeometry(0.17, 0.225, 24, 1, -0.9, 1.8), [])
  const items = useMemo(() => Array.from({ length: count }, () => new THREE.MeshBasicMaterial({ color: '#ffb224', transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), [])
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(() => {
    const f = get()
    for (let i = 0; i < count; i++) {
      const m = refs.current[i]
      if (!m) continue
      const w = f.waves[i]
      m.visible = !!w
      if (!w) continue
      m.position.set(w.x, w.y, 0.14)
      m.rotation.z = w.angle
      m.scale.setScalar(w.scale)
      items[i].opacity = w.a
    }
  })
  return (
    <>
      {items.map((mat, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)} geometry={geo} material={mat} renderOrder={1022} />
      ))}
    </>
  )
}

// ---------- titik makhraj ----------
function starShape(r1: number, r2: number, n = 5) {
  const s = new THREE.Shape()
  for (let i = 0; i <= n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  return s
}

let haloTex: THREE.Texture | null = null
function haloTexture() {
  if (haloTex) return haloTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,.95)')
  g.addColorStop(0.18, 'rgba(255,255,255,.55)')
  g.addColorStop(0.5, 'rgba(255,255,255,.14)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  haloTex = new THREE.CanvasTexture(c)
  return haloTex
}

export function ContactGlow() {
  const { get, hideLabels, seq } = useFrameCtx()
  const spec = useActiveSpec()
  const group = useRef<THREE.Group>(null)
  const bill = useRef<THREE.Group>(null)
  const halo = useRef<THREE.Sprite>(null)
  const pulse = useRef<THREE.Mesh>(null)
  const ripple = useRef<THREE.Mesh>(null)
  const label = useRef<HTMLElement | null>(null)
  const starGeo = useMemo(() => new THREE.ShapeGeometry(starShape(0.15, 0.066)), [])
  const mats = useMemo(() => {
    const base = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide } as const
    return {
      star: new THREE.MeshBasicMaterial({ color: '#ff7a1a', ...base }),
      ring: new THREE.MeshBasicMaterial({ color: '#ff9a4d', ...base }),
      rip: new THREE.MeshBasicMaterial({ color: '#ffb224', ...base }),
      halo: new THREE.SpriteMaterial({ map: haloTexture(), color: '#ff6a00', transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    }
  }, [])
  useFrame(({ clock, camera }) => {
    const f = get()
    const s = f.spec
    const g = f.layers.contact ? f.glow : 0
    const [x, y, z] = s.contactPoint
    const nasal = f.nasalAmount > 0.5 && s.makhrajId !== 17 && s.contactLabel.startsWith('Khaisyum')
    if (group.current) {
      group.current.visible = g > 0.03
      group.current.position.set(x, y, z < -0.1 ? z : 0.1)
    }
    bill.current?.quaternion.copy(camera.quaternion)
    const T = clock.elapsedTime
    if (bill.current) bill.current.scale.setScalar((0.55 + 0.45 * g) * (1 + 0.07 * Math.sin(T * 5)))
    mats.star.opacity = Math.min(1, g * 1.2)
    mats.star.color.set(nasal ? '#19d39b' : '#ff7a1a')
    if (halo.current) {
      halo.current.scale.setScalar((s.contact === 'none' ? 2 : 1.25) * (0.85 + 0.15 * Math.sin(T * 3.1)))
      mats.halo.opacity = 0.75 * g
      mats.halo.color.set(nasal ? '#00c48a' : '#ff6a00')
    }
    if (pulse.current) {
      const u = (T * 0.8) % 1
      pulse.current.scale.setScalar(0.6 + u * 2.4)
      mats.ring.opacity = g * (1 - u) * 0.7
      mats.ring.color.set(nasal ? '#5be8bd' : '#ff9a4d')
    }
    if (ripple.current) {
      ripple.current.visible = f.ripple > 0 && f.ripple < 1
      ripple.current.scale.setScalar(0.4 + f.ripple * 4)
      mats.rip.opacity = 1 - f.ripple
    }
    if (label.current) {
      const on = g > 0.5 && !!s.contactLabel && (!seq || f.labelOn !== false)
      label.current.style.opacity = on ? '1' : '0'
      if (on && label.current.textContent !== s.contactLabel) label.current.textContent = s.contactLabel
      label.current.classList.toggle('label3d--nasal', nasal)
    }
  })
  return (
    <group ref={group}>
      <sprite ref={halo} material={mats.halo} renderOrder={1028} />
      <group ref={bill}>
        <mesh geometry={starGeo} material={mats.star} renderOrder={1030} />
        <mesh ref={pulse} material={mats.ring} renderOrder={1029}>
          <ringGeometry args={[0.13, 0.145, 40]} />
        </mesh>
        <mesh ref={ripple} material={mats.rip} renderOrder={1029}>
          <ringGeometry args={[0.13, 0.17, 40]} />
        </mesh>
      </group>
      {!hideLabels && (
        <Label el={label} hidden position={[0, 0.42, 0]} z={20} className="label3d label3d--contact label3d--fade" text={spec.contactLabel} />
      )}
    </group>
  )
}

export function Ithbaq() {
  const { get } = useFrameCtx()
  const spec = useActiveSpec()
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, depthTest: false, opacity: 0, toneMapped: false }), [])
  const geo = useMemo(() => {
    if (!spec.ithbaq) return null
    const [a, b] = spec.ithbaq
    const pts = Array.from({ length: 21 }, (_, i) => {
      const x = a + ((b - a) * i) / 20
      return new THREE.Vector3(x, palateYAt(x) - 0.07, 0.09)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.04, 8)
  }, [spec.ithbaq])
  useFrame(() => {
    const f = get()
    mat.opacity = f.layers.contact && f.phase === 'contact' ? 0.85 * f.glow : 0
  })
  if (!geo) return null
  return <mesh geometry={geo} material={mat} renderOrder={1025} />
}

export function RaiseArrow() {
  const { get, hideLabels, seq } = useFrameCtx()
  const spec = useActiveSpec()
  const group = useRef<THREE.Group>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f08ac8', depthTest: false, transparent: true, toneMapped: false }), [])
  const [show, setShow] = useState(false)
  useFrame(({ clock }) => {
    const f = get()
    const on = f.spec.tafkhim && f.layers.extras !== false && (seq ? f.w > 0.3 : f.t > 0.6) && f.phase !== 'release'
    if (group.current) {
      group.current.visible = on
      const [bx, by] = f.pose.tongue.dorsumBack
      group.current.position.set(bx - 0.2, by - 0.75 + 0.06 * Math.sin(clock.elapsedTime * 4), 0.12)
    }
    if (on !== show) setShow(on)
  })
  return (
    <group ref={group} visible={false}>
      <mesh position={[0, 0.25, 0]} renderOrder={1026} material={mat}>
        <cylinderGeometry args={[0.035, 0.035, 0.5, 12]} />
      </mesh>
      <mesh position={[0, 0.6, 0]} renderOrder={1026} material={mat}>
        <coneGeometry args={[0.1, 0.22, 20]} />
      </mesh>
      {show && !hideLabels && spec.focus === 'tongue' && (
        <Label position={[0, -0.18, 0]} className="label3d label3d--raise" text="pangkal lidah naik" />
      )}
    </group>
  )
}

export function GapMarker() {
  const { get, spec, hideLabels, seq } = useFrameCtx()
  const [on, setOn] = useState(false)
  const x = spec.target.tongue.dorsumMid[0]
  const y0 = spec.target.tongue.dorsumMid[1]
  const y1 = palateYAt(x)
  useFrame(() => {
    const v = get().phase === 'contact'
    if (v !== on) setOn(v)
  })
  if (seq || !on || spec.focus !== 'tongue' || spec.ithbaq || y1 - y0 < 0.12) return null
  return (
    <group>
      <mesh position={[x, (y0 + y1) / 2, 0.1]} renderOrder={1026}>
        <boxGeometry args={[0.03, y1 - y0 - 0.04, 0.01]} />
        <meshBasicMaterial color={FX.breath} depthTest={false} transparent />
      </mesh>
      {!hideLabels && (
        <Label position={[x + 0.35, (y0 + y1) / 2, 0.1]} className="label3d" text="celah" />
      )}
    </group>
  )
}

export function InhirafArrow() {
  const { get, hideLabels, seq } = useFrameCtx()
  const spec = useActiveSpec()
  const [on, setOn] = useState(false)
  const [x, y] = spec.contactPoint
  useFrame(() => {
    const f = get()
    const v = f.phase === 'contact' && f.layers.extras !== false
    if (v !== on) setOn(v)
  })
  // pada rangkaian, panah hanya mengganggu karena lam lewat sangat cepat
  if (seq || !spec.inhiraf || !on) return null
  return (
    <group>
      <QuadraticBezierLine start={[x - 0.9, y + 0.1, 0.1]} mid={[x - 0.2, y - 0.1, -1.4]} end={[x + 0.9, y - 0.75, 0.1]} color="#4aa8ff" lineWidth={3} dashed dashSize={0.12} gapSize={0.06} depthTest={false} renderOrder={1027} />
      <mesh position={[x + 0.9, y - 0.75, 0.1]} rotation={[0, 0, -Math.PI / 1.6]} renderOrder={1027}>
        <coneGeometry args={[0.07, 0.18, 16]} />
        <meshBasicMaterial color="#4aa8ff" depthTest={false} transparent toneMapped={false} />
      </mesh>
      {!hideLabels && (
        <Label position={[x + 0.2, y - 0.75, 0.1]} className="label3d" text="udara berbelok" />
      )}
    </group>
  )
}

export function Istithalah() {
  const { get } = useFrameCtx()
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const f = get()
    if (!ref.current) return
    ref.current.visible = f.istithalahX !== null
    if (f.istithalahX !== null) ref.current.position.set(f.istithalahX, palateYAt(f.istithalahX) - 0.35, -0.95)
  })
  return (
    <mesh ref={ref} renderOrder={1028} visible={false}>
      <sphereGeometry args={[0.1, 20, 14]} />
      <meshBasicMaterial color="#ff7a1a" depthTest={false} transparent opacity={0.9} toneMapped={false} />
    </mesh>
  )
}

export function Vibration() {
  const { get, hideLabels } = useFrameCtx()
  const ref = useRef<HTMLElement | null>(null)
  useFrame(() => {
    const f = get()
    if (ref.current) ref.current.style.opacity = f.vibrating && f.layers.folds ? '1' : '0'
  })
  if (hideLabels) return null
  return <Label el={ref} hidden wave position={[-0.2, -2.65, 0.1]} className="label3d label3d--vibrate label3d--fade" text="pita suara bergetar" />
}

export function TipFocus() {
  const { spec, get } = useFrameCtx()
  const tip = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (tip.current) {
      const [tx, ty] = get().pose.tongue.tip
      tip.current.position.set(tx, ty, 0.1)
    }
  })
  if (spec.focus !== 'tip') return null
  const mat = <meshBasicMaterial color={FX.raise} transparent opacity={0.35} depthTest={false} />
  return (
    <>
      <mesh ref={tip} renderOrder={1024}>
        <sphereGeometry args={[0.3, 20, 14]} />
        {mat}
      </mesh>
      <mesh position={[4.25, 0, 0.1]} renderOrder={1024}>
        <sphereGeometry args={[0.35, 20, 14]} />
        {mat}
      </mesh>
    </>
  )
}
