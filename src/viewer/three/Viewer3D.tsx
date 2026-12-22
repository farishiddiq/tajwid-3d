import { OrbitControls, RoundedBox } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import Label from './Label'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { loadModelConfig, type ModelConfig } from '../../anatomy/modelSpec'
import { FX, ORGAN_COLORS } from '../../anatomy/palette'
import { tongueOutline } from '../../anatomy/pose'
import { DEPTH, organLabel, PROFILE, tongueLabel, type OrganId, type V3 } from '../../anatomy/shapes'
import type { Sequence } from '../../engine/sequence'
import type { AnimSpec } from '../../engine/spec'
import { useApp } from '../../store'
import { CAMERA_PRESETS, DEFAULT_PRESET, presetView, type CameraSync, type ViewerController } from '../controller'
import ArtistAnatomy from './ArtistAnatomy'
import Calibration from './Calibration'
import { Breath, ContactGlow, GapMarker, InhirafArrow, Istithalah, Ithbaq, RaiseArrow, Streams, TipFocus, Vibration, Waves } from './effects'
import { FrameProvider, useFrameCtx, type HoverFn } from './frameCtx'
import { extrudeHalf, HalfPillow } from './geom'

export interface Marker {
  id: number
  point: V3
  label: string
  active: boolean
}

export interface Viewer3DProps {
  spec: AnimSpec
  seq?: Sequence | null
  cut?: boolean | null
  controller: ViewerController
  sync?: CameraSync
  hideLabels?: boolean
  markers?: Marker[]
  onMarker?: (id: number) => void
}

// ---------- material ----------
function lighten(hex: string, amt: number) {
  return new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), amt)
}

function useOrganMaterials(color: string) {
  return useMemo(() => {
    const cap = new THREE.MeshStandardMaterial({ color: lighten(color, 0.28), roughness: 0.75 })
    const side = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.02 })
    return [cap, side]
  }, [color])
}

// ---------- label hover ----------

function hoverHandlers(id: OrganId, onHover: HoverFn, labelFor?: (p: THREE.Vector3) => string) {
  const show = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    e.stopPropagation()
    onHover({ text: labelFor ? labelFor(e.point) : organLabel(id), point: [e.point.x, e.point.y, e.point.z] })
  }
  return {
    onPointerMove: show,
    onClick: show,
    onPointerOut: () => onHover(null),
  }
}

// ---------- organ statis ----------
function Organ({ id, points, depth, color, onHover, bevel }: { id: OrganId; points: [number, number][]; depth: number; color: string; onHover: HoverFn; bevel?: number }) {
  const geo = useMemo(() => extrudeHalf(points, depth, bevel), [points, depth, bevel])
  const mats = useOrganMaterials(color)
  return <mesh geometry={geo} material={mats} {...hoverHandlers(id, onHover)} />
}

function Anatomy({ onHover }: { onHover: HoverFn }) {
  const organs = useApp((s) => s.organs)
  const skinOpacity = useApp((s) => s.skinOpacity)
  const { get } = useFrameCtx()
  const jaw = useRef<THREE.Group>(null)
  const upperLip = useRef<THREE.Group>(null)
  const lowerLip = useRef<THREE.Group>(null)
  const velum = useRef<THREE.Group>(null)
  const folds = useRef<THREE.Mesh>(null)
  const nasalMat = useRef<THREE.MeshStandardMaterial>(null)
  const foldMat = useMemo(() => new THREE.MeshStandardMaterial({ color: ORGAN_COLORS.folds, roughness: 0.4, emissive: FX.vibrate, emissiveIntensity: 0 }), [])

  const skin = useMemo(() => {
    const geo = extrudeHalf(PROFILE.skin, DEPTH.skin, 0.25)
    const hidden = new THREE.MeshBasicMaterial({ visible: false })
    const mat = new THREE.MeshStandardMaterial({ color: ORGAN_COLORS.skin, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 })
    return { geo, mats: [hidden, mat], mat }
  }, [])
  skin.mat.opacity = skinOpacity
  skin.mat.visible = skinOpacity > 0.01

  const nasalGeo = useMemo(() => extrudeHalf(PROFILE.nasal, DEPTH.nasal, 0.1), [])
  const molars = PROFILE.molarsX.map(([a, b]) => ({ x: (a + b) / 2, w: b - a - 0.04 }))
  const mz = (PROFILE.molarZ[0] + PROFILE.molarZ[1]) / 2
  const md = PROFILE.molarZ[1] - PROFILE.molarZ[0]

  useFrame(() => {
    const f = get()
    const p = f.pose
    if (jaw.current) jaw.current.position.y = -p.jaw
    if (upperLip.current) {
      upperLip.current.position.set(p.lips.upper[0], p.lips.upper[1], 0)
      upperLip.current.scale.set(1 + p.lips.round * 0.22, 1 + p.lips.round * 0.04, 1 - p.lips.round * 0.45)
    }
    if (lowerLip.current) {
      lowerLip.current.position.set(p.lips.lower[0], p.lips.lower[1], 0)
      lowerLip.current.scale.set(1 + p.lips.round * 0.22, 1 + p.lips.round * 0.04, 1 - p.lips.round * 0.45)
    }
    if (velum.current) velum.current.rotation.z = p.velum * PROFILE.velumLowered
    if (folds.current) {
      const depth = Math.max(0.04, 0.45 * f.foldClosure)
      folds.current.scale.z = depth
      folds.current.position.z = -0.45 + depth / 2
      foldMat.emissiveIntensity = f.vibrating ? 0.6 + 0.4 * Math.sin(f.t * 60) : 0
    }
    if (nasalMat.current) nasalMat.current.opacity = 0.16 + 0.3 * f.nasalAmount
  })

  const [vx, vy] = PROFILE.velumPivot
  return (
    <group>
      {organs.skin && <mesh geometry={skin.geo} material={skin.mats} raycast={() => null} renderOrder={10} />}
      {organs.nasal && (
        <mesh geometry={nasalGeo} {...hoverHandlers('nasal', onHover)}>
          <meshStandardMaterial ref={nasalMat} color={ORGAN_COLORS.nasal} transparent opacity={0.16} depthWrite={false} />
        </mesh>
      )}
      {organs.palate && <Organ id="palate" points={PROFILE.maxilla} depth={DEPTH.maxilla} color={ORGAN_COLORS.palate} onHover={onHover} />}
      {organs.velum && (
        <group ref={velum} position={[vx, vy, 0]}>
          <group position={[-vx, -vy, 0]}>
            <Organ id="velum" points={PROFILE.velum} depth={DEPTH.velum} color={ORGAN_COLORS.velum} onHover={onHover} />
          </group>
        </group>
      )}
      {organs.throat && (
        <>
          <Organ id="throat" points={PROFILE.pharynx} depth={DEPTH.pharynx} color={ORGAN_COLORS.throat} onHover={onHover} />
          <Organ id="throat" points={PROFILE.larynx} depth={DEPTH.larynx} color={ORGAN_COLORS.throat} onHover={onHover} />
          <Organ id="throat" points={PROFILE.epiglottis} depth={DEPTH.epiglottis} color={ORGAN_COLORS.velum} onHover={onHover} bevel={0.03} />
        </>
      )}
      {organs.vocalFolds && (
        <mesh ref={folds} position={[(PROFILE.vocalFolds.x[0] + PROFILE.vocalFolds.x[1]) / 2, PROFILE.vocalFolds.y, -0.2]} material={foldMat} {...hoverHandlers('vocalFolds', onHover)}>
          <boxGeometry args={[PROFILE.vocalFolds.x[1] - PROFILE.vocalFolds.x[0], 0.11, 1]} />
        </mesh>
      )}
      {organs.incisors && <Organ id="incisors" points={PROFILE.upperIncisor} depth={DEPTH.incisor} color={ORGAN_COLORS.teeth} onHover={onHover} bevel={0.03} />}
      {organs.molars &&
        molars.map((m, i) => (
          <RoundedBox key={`u${i}`} args={[m.w, PROFILE.upperMolarY[1] - PROFILE.upperMolarY[0], md]} radius={0.06} position={[m.x, (PROFILE.upperMolarY[0] + PROFILE.upperMolarY[1]) / 2, mz]} {...hoverHandlers('molars', onHover)}>
            <meshStandardMaterial color={ORGAN_COLORS.teeth} roughness={0.35} />
          </RoundedBox>
        ))}
      {organs.lips && (
        <group ref={upperLip}>
          <Organ id="lips" points={PROFILE.upperLip} depth={DEPTH.lip} color={ORGAN_COLORS.lips} onHover={onHover} bevel={0.08} />
        </group>
      )}
      <group ref={jaw}>
        {organs.jaw && <Organ id="jaw" points={PROFILE.mandible} depth={DEPTH.mandible} color={ORGAN_COLORS.jaw} onHover={onHover} />}
        {organs.incisors && <Organ id="incisors" points={PROFILE.lowerIncisor} depth={DEPTH.incisor} color={ORGAN_COLORS.teeth} onHover={onHover} bevel={0.03} />}
        {organs.molars &&
          molars.map((m, i) => (
            <RoundedBox key={`l${i}`} args={[m.w, PROFILE.lowerMolarY[1] - PROFILE.lowerMolarY[0], md]} radius={0.06} position={[m.x, (PROFILE.lowerMolarY[0] + PROFILE.lowerMolarY[1]) / 2, mz]} {...hoverHandlers('molars', onHover)}>
              <meshStandardMaterial color={ORGAN_COLORS.teeth} roughness={0.35} />
            </RoundedBox>
          ))}
      </group>
      {organs.lips && (
        <group ref={lowerLip}>
          <Organ id="lips" points={PROFILE.lowerLip} depth={DEPTH.lip} color={ORGAN_COLORS.lips} onHover={onHover} bevel={0.08} />
        </group>
      )}
      {organs.tongue && <Tongue onHover={onHover} labelFor={tongueLabel} />}
    </group>
  )
}

function Tongue({ onHover, labelFor }: { onHover: HoverFn; labelFor: (p: THREE.Vector3) => string }) {
  const { get } = useFrameCtx()
  const pillow = useMemo(() => new HalfPillow(13 * 6, 9), [])
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: ORGAN_COLORS.tongue, roughness: 0.45, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: lighten(ORGAN_COLORS.tongue, 0.25), roughness: 0.8, side: THREE.DoubleSide }),
    ],
    [],
  )
  const lastKey = useRef('')
  useFrame(() => {
    const f = get()
    const outline = tongueOutline(f.pose)
    const key = outline.map((p) => p[0].toFixed(3) + p[1].toFixed(3)).join()
    if (key === lastKey.current) return
    lastKey.current = key
    const tipX = f.pose.tongue.tip[0]
    pillow.update(outline, DEPTH.tongue, (x) => {
      const k = Math.max(0, Math.min(1, (tipX - x) / 1.5))
      return 0.35 + 0.65 * k * k * (3 - 2 * k)
    })
  })
  return <mesh geometry={pillow.geometry} material={mats} {...hoverHandlers('tongue', onHover, labelFor)} />
}

// ---------- titik makhraj interaktif ----------
function Markers({ markers, onMarker }: { markers: Marker[]; onMarker?: (id: number) => void }) {
  return (
    <>
      {markers.map((m) => (
        <group key={m.id} position={[m.point[0], m.point[1], m.point[2] < -0.1 ? m.point[2] : 0.12]}>
          <mesh
            renderOrder={1040}
            onClick={(e) => {
              e.stopPropagation()
              onMarker?.(m.id)
            }}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <sphereGeometry args={[m.active ? 0.14 : 0.1, 16, 12]} />
            <meshBasicMaterial color={m.active ? FX.contact : '#334155'} depthTest={false} transparent />
          </mesh>
          <Label position={[0, 0.24, 0]} z={30} className={`marker3d${m.active ? ' marker3d--active' : ''}`} text={String(m.id)} title={`Makhraj ${m.id}: ${m.label}`} onClick={() => onMarker?.(m.id)} />
        </group>
      ))}
    </>
  )
}

// ---------- kamera ----------
function CameraRig({ controller, sync }: { controller: ViewerController; sync?: CameraSync }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; k: number } | null>(null)
  const interacting = useRef(false)
  const seen = useRef(-1)

  useEffect(() => {
    // sudut yang diminta sebelum kanvas siap langsung dipakai, tanpa animasi
    const first = presetView(controller.cameraRequest.preset, useApp.getState().cut)
    if (controls.current && controller.cameraRequest.nonce > 0) {
      camera.position.set(...first.position)
      controls.current.target.set(...first.target)
      controls.current.update()
    }
    return controller.onCamera(() => {
      const p = presetView(controller.cameraRequest.preset, useApp.getState().cut)
      const c = controls.current
      if (!c) return
      anim.current = {
        from: camera.position.clone(),
        to: new THREE.Vector3(...p.position),
        tFrom: c.target.clone(),
        tTo: new THREE.Vector3(...p.target),
        k: 0,
      }
    })
  }, [controller, camera])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (anim.current) {
      const a = anim.current
      a.k = Math.min(1, a.k + dt / 0.6)
      const e = a.k * a.k * (3 - 2 * a.k)
      camera.position.lerpVectors(a.from, a.to, e)
      c.target.lerpVectors(a.tFrom, a.tTo, e)
      c.update()
      if (a.k >= 1) anim.current = null
    }
    if (!sync) return
    if (interacting.current || anim.current) {
      sync.write(controller.id, camera.position, c.target)
      seen.current = sync.version
    } else if (sync.version !== seen.current) {
      seen.current = sync.version
      if (sync.source !== controller.id) {
        camera.position.set(...sync.position)
        c.target.set(...sync.target)
        c.update()
      }
    }
  })

  const p = CAMERA_PRESETS[DEFAULT_PRESET]
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={p.target}
      enableDamping
      dampingFactor={0.12}
      minDistance={0.3}
      maxDistance={40}
      onStart={() => (interacting.current = true)}
      onEnd={() => {
        // biarkan damping selesai lalu berhenti menulis
        setTimeout(() => (interacting.current = false), 400)
      }}
    />
  )
}

function HoverLabel({ hover }: { hover: { text: string; point: [number, number, number] } | null }) {
  if (!hover) return null
  return <Label position={hover.point} z={50} className="label3d label3d--hover" text={hover.text} />
}

/** Selama model dimuat: tulisan saja; animasi diulang dari awal begitu modelnya siap. */
function Memuat({ controller }: { controller: ViewerController }) {
  useEffect(
    () => () => {
      if (controller.timeline.state.playing) controller.timeline.restart()
    },
    [controller],
  )
  return <Label position={[1.1, 0, 0]} className="label3d label3d--hover" text="Memuat model 3D…" />
}

class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode; url: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.warn(`[Tajwid 3D] Model ${this.props.url} gagal dimuat, memakai model prosedural.`, err)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** Model artist (glTF) bila diatur di public/models/model.json, selain itu model prosedural. */
function AnatomySwitch({ onHover, controller }: { onHover: HoverFn; controller: ViewerController }) {
  const [cfg, setCfg] = useState<ModelConfig | null>(null)
  useEffect(() => {
    let alive = true
    void loadModelConfig().then((c) => alive && setCfg(c))
    return () => {
      alive = false
    }
  }, [])
  const procedural = <Anatomy onHover={onHover} />
  if (!cfg) return <Memuat controller={controller} />
  if (!cfg.url) return procedural
  return (
    <ModelBoundary fallback={procedural} url={cfg.url}>
      <Suspense fallback={<Memuat controller={controller} />}>
        <ArtistAnatomy config={cfg} url={cfg.url} onHover={onHover} />
      </Suspense>
    </ModelBoundary>
  )
}

/** Pencahayaan studio: pantulan lembut dari ruangan virtual + lampu utama hangat + lampu tepi dingin. */
function Studio() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const env = pm.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = env.texture
    scene.environmentIntensity = 0.42
    return () => {
      scene.environment = null
      env.dispose()
      pm.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <hemisphereLight args={['#fff4ec', '#3a2f3a', 0.55]} />
      <directionalLight position={[7, 9, 11]} intensity={1.9} color="#fff1e2" />
      <directionalLight position={[-9, 4, -7]} intensity={1.6} color="#8fc4ff" />
      <directionalLight position={[3, -6, 8]} intensity={0.35} color="#ffd9d0" />
    </>
  )
}

export default function Viewer3D({ spec, seq = null, cut = null, controller, sync, hideLabels = false, markers, onMarker }: Viewer3DProps) {
  const [hover, setHover] = useState<{ text: string; point: [number, number, number] } | null>(null)
  const calibrate = useApp((s) => s.calibrate)
  const p = CAMERA_PRESETS[DEFAULT_PRESET]
  return (
    <Canvas
      camera={{ position: p.position, fov: 32, near: 0.05, far: 200 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, stencil: true }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true
        gl.toneMapping = THREE.NeutralToneMapping
        gl.toneMappingExposure = 1.05
      }}
      onPointerMissed={() => setHover(null)}
    >
      <Studio />
      <FrameProvider spec={spec} seq={seq} cut={cut} controller={controller} hideLabels={hideLabels}>
        <AnatomySwitch controller={controller} onHover={hideLabels ? () => undefined : setHover} />
        {calibrate && <Calibration />}
        <Streams />
        <Breath />
        <Waves />
        <ContactGlow />
        <Ithbaq />
        <RaiseArrow />
        <GapMarker />
        <InhirafArrow />
        <Istithalah />
        <Vibration />
        <TipFocus />
        {markers && <Markers markers={markers} onMarker={onMarker} />}
      </FrameProvider>
      <HoverLabel hover={hideLabels ? null : hover} />
      <CameraRig controller={controller} sync={sync} />
    </Canvas>
  )
}
