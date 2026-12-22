import { useGLTF } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { ModelConfig } from '../../anatomy/modelSpec'
import { organLabel, tongueLabel } from '../../anatomy/shapes'
import { useApp } from '../../store'
import { useFrameCtx, type HoverFn } from './frameCtx'
import { buildRig, driveRig, isLining, isSection } from './rig'
import { SectionCaps } from './sectionCaps'

const DRACO_PATH = `${import.meta.env.BASE_URL}draco/`
/** menyisakan z ≤ 0 (setengah kiri), bidang potong menghadap kamera samping */
const CUT_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)

const DIR = new THREE.Vector3()

/** Model glTF dari 3D artist, digerakkan oleh data pose & frame yang sama dengan model prosedural. */
export default function ArtistAnatomy({ url, config, onHover }: { url: string; config: ModelConfig; onHover: HoverFn }) {
  const gltf = useGLTF(`${import.meta.env.BASE_URL}${url.replace(/^\.?\//, '')}`, DRACO_PATH, true)
  const { get, cut: forced } = useFrameCtx()
  const group = useRef<THREE.Group>(null)
  // satu klon per viewer (mode bandingkan memakai dua viewer)
  const rig = useMemo(() => buildRig(cloneSkinned(gltf.scene), config.tongue), [gltf, config.tongue])

  useEffect(() => {
    const r = rig.report
    console.info(`[Tajwid 3D] Model artist dimuat: ${url} · lidah: ${r.tongueMode} · tulang: ${r.bones} · morph: ${r.morphs.length}`)
    for (const w of r.warnings) console.warn(`[Tajwid 3D] ${w}`)
  }, [rig, url])

  // potongan sagital: buang separuh kanan (z > 0) dengan clipping plane; permukaan dalam diberi warna lebih gelap
  const userCut = useApp((s) => s.cut)
  const cut = forced ?? userCut
  useEffect(() => {
    const planes = cut ? [CUT_PLANE] : []
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || o.userData.capHelper || isSection(o)) return
      for (const material of Array.isArray(m.material) ? m.material : [m.material]) {
        material.clippingPlanes = planes
        material.side = isLining(o) ? THREE.FrontSide : cut || material.transparent || rig.skinMaterials.includes(material) ? THREE.DoubleSide : THREE.FrontSide
        material.needsUpdate = true
      }
    })
  }, [rig, cut])

  const caps = useMemo(() => new SectionCaps(rig.root, CUT_PLANE, rig.organOf), [rig])

  useFrame(({ camera }) => {
    const s = useApp.getState()
    // dipotong & dilihat dari sisi potongan: kepala padat seperti atlas; dari depan/atas/luar kulit kembali tembus pandang
    const facing = cut ? THREE.MathUtils.smoothstep(-camera.getWorldDirection(DIR).z, 0.3, 0.62) : 0
    driveRig(rig, get(), { organs: s.organs, skinOpacity: THREE.MathUtils.lerp(s.skinOpacity, s.skinOpacityCut, facing), cut })
    caps.update(cut)
  })

  const show = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    let o: THREE.Object3D | null = e.object
    while (o && !rig.organOf.has(o)) o = o.parent
    if (!o) return
    e.stopPropagation()
    const organ = rig.organOf.get(o)!
    let text = organLabel(organ)
    if (organ === 'tongue' && group.current) text = tongueLabel(group.current.worldToLocal(e.point.clone()))
    onHover({ text, point: [e.point.x, e.point.y, e.point.z] })
  }

  const t = config.transform
  return (
    <group ref={group} position={t.position} rotation={t.rotation} scale={t.scale} onPointerMove={show} onClick={show} onPointerOut={() => onHover(null)}>
      <primitive object={rig.root} />
    </group>
  )
}
