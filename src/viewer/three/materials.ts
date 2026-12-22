// Material organ: jaringan basah bertekstur halus, gigi mengilap, kulit seperti kaca, dan penampang berserat.
// Semua tekstur dihitung di shader (tanpa berkas gambar), sehingga tetap tajam saat diperbesar.
import * as THREE from 'three'
import type { OrganId } from '../../anatomy/shapes'

const NOISE = /* glsl */ `
float tjHash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tjNoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(tjHash(i),tjHash(i+vec3(1,0,0)),f.x),mix(tjHash(i+vec3(0,1,0)),tjHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(tjHash(i+vec3(0,0,1)),tjHash(i+vec3(1,0,1)),f.x),mix(tjHash(i+vec3(0,1,1)),tjHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`

interface Look { roughness: number; clearcoat: number; coatRough: number; bump: number; freq: number; mottled: number }
const LOOK: Partial<Record<OrganId, Look>> = {
  tongue: { roughness: 0.5, clearcoat: 0.55, coatRough: 0.32, bump: 0.32, freq: 24, mottled: 0.16 },
  lips: { roughness: 0.42, clearcoat: 0.5, coatRough: 0.3, bump: 0.12, freq: 14, mottled: 0.1 },
  palate: { roughness: 0.45, clearcoat: 0.6, coatRough: 0.28, bump: 0.12, freq: 9, mottled: 0.14 },
  velum: { roughness: 0.42, clearcoat: 0.65, coatRough: 0.26, bump: 0.1, freq: 9, mottled: 0.14 },
  throat: { roughness: 0.46, clearcoat: 0.6, coatRough: 0.3, bump: 0.14, freq: 8, mottled: 0.16 },
  incisors: { roughness: 0.22, clearcoat: 0.9, coatRough: 0.08, bump: 0, freq: 1, mottled: 0.03 },
  molars: { roughness: 0.24, clearcoat: 0.9, coatRough: 0.1, bump: 0, freq: 1, mottled: 0.04 },
  jaw: { roughness: 0.7, clearcoat: 0.1, coatRough: 0.5, bump: 0.1, freq: 6, mottled: 0.12 },
  vocalFolds: { roughness: 0.35, clearcoat: 0.7, coatRough: 0.2, bump: 0.05, freq: 10, mottled: 0.06 },
}

/** Mengganti material bawaan model dengan material organ yang lebih hidup. */
export function organMaterial(src: THREE.Material, organ: OrganId): THREE.Material {
  if (src.userData.tajwid || !(src instanceof THREE.MeshStandardMaterial)) return src
  const look = LOOK[organ]
  const m = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: src.color,
    emissive: src.emissive,
    emissiveIntensity: src.emissiveIntensity,
    transparent: src.transparent,
    opacity: src.opacity,
    depthWrite: src.depthWrite,
    side: src.side,
    roughness: look?.roughness ?? src.roughness,
    clearcoat: look?.clearcoat ?? 0,
    clearcoatRoughness: look?.coatRough ?? 0.4,
    envMapIntensity: 0.9,
  })
  m.userData.tajwid = true
  const glass = organ === 'skin' || organ === 'nasal'
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTj = position;')
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTj;\n${NOISE}`)
    if (look && look.bump > 0)
      f = f.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec3 q = vTj * ${look.freq.toFixed(1)}; float e = 0.35; float h0 = tjNoise(q);
          vec3 g = vec3(tjNoise(q+vec3(e,0,0))-h0, tjNoise(q+vec3(0,e,0))-h0, tjNoise(q+vec3(0,0,e))-h0) / e;
          normal = normalize(normal - mat3(viewMatrix) * g * ${look.bump.toFixed(3)}); }`,
      )
    if (look)
      f = f.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= 1.0 + ${look.mottled.toFixed(3)} * (tjNoise(vTj*2.3) + 0.6*tjNoise(vTj*7.0) - 0.8);`,
      )
    // sisi dalam organ (terlihat lewat bidang potong) lebih gelap; kulit kaca menguat di tepi (fresnel)
    f = f.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      ${glass
        ? 'float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.a = clamp(gl_FragColor.a * (0.45 + 2.6 * fr * fr), 0.0, 0.95);'
        : 'if (!gl_FrontFacing) gl_FragColor.rgb *= 0.5;'}`,
    )
    sh.fragmentShader = f
  }
  m.customProgramCacheKey = () => `tj-${organ}`
  return m
}

/** Penampang organ: serat otot untuk lidah, butiran halus untuk jaringan lain. */
export function capMaterial(color: THREE.Color, organ: OrganId | undefined): THREE.MeshStandardMaterial {
  const muscle = organ === 'tongue' || organ === 'lips' || organ === 'velum'
  const m = new THREE.MeshStandardMaterial({
    color, roughness: 0.62, envMapIntensity: 0.55,
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTj = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTj;\n${NOISE}`).replace(
      '#include <color_fragment>',
      muscle
        ? `#include <color_fragment>
           { vec2 c = vTj.xy - vec2(0.9, -1.9); float ang = atan(c.y, c.x); float r = length(c);
             float fib = tjNoise(vec3(ang * 34.0, r * 1.6, 1.0)) * 0.65 + tjNoise(vec3(ang * 78.0, r * 3.0, 4.0)) * 0.35;
             diffuseColor.rgb *= 0.84 + 0.32 * fib; }`
        : `#include <color_fragment>
           diffuseColor.rgb *= 0.9 + 0.2 * (0.6*tjNoise(vTj*9.0) + 0.4*tjNoise(vTj*26.0));`,
    )
  }
  m.customProgramCacheKey = () => (muscle ? 'tj-cap-m' : 'tj-cap')
  return m
}
