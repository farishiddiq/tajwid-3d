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

interface Look { roughness: number; clearcoat: number; coatRough: number; bump: number; freq: number; mottled: number; /** menggelap ke arah samping (kedalaman rongga) */ deep?: number }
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
/** Tampilan per jaringan (nama material di model bawaan); mengalahkan tampilan per organ. */
const TISSUE_LOOK: Record<string, Look> = {
  kulit: { roughness: 0.58, clearcoat: 0.12, coatRough: 0.5, bump: 0.07, freq: 26, mottled: 0.07 },
  mukosa: { roughness: 0.42, clearcoat: 0.6, coatRough: 0.28, bump: 0.12, freq: 7, mottled: 0.16, deep: 0.5 },
  tulang: { roughness: 0.68, clearcoat: 0.08, coatRough: 0.5, bump: 0.12, freq: 11, mottled: 0.12 },
  rawan: { roughness: 0.4, clearcoat: 0.45, coatRough: 0.3, bump: 0.05, freq: 8, mottled: 0.06 },
  gusi: { roughness: 0.4, clearcoat: 0.65, coatRough: 0.25, bump: 0.08, freq: 16, mottled: 0.12 },
}

/** Posisi rahang & bibir yang dibagikan ke shader kulit, supaya wajah ikut bergerak tanpa terputus dari bibir. */
export interface FaceUniforms {
  /** x,y bibir atas · x,y bibir bawah */
  uLip: { value: THREE.Vector4 }
  /** turunnya rahang · kebulatan bibir */
  uFace: { value: THREE.Vector2 }
}
export const faceUniforms = (): FaceUniforms => ({ uLip: { value: new THREE.Vector4() }, uFace: { value: new THREE.Vector2() } })

const FACE = /* glsl */ `
uniform vec4 uLip; uniform vec2 uFace;
vec3 tjLip(vec3 p, vec3 c, vec2 d){ return c + (p - c) * vec3(1.0 + uFace.y * 0.22, 1.0 + uFace.y * 0.04, 1.0 - uFace.y * 0.45) + vec3(d, 0.0); }
vec3 tjFace(vec3 p){
  float jaw = smoothstep(0.4, 2.6, p.x) * smoothstep(0.05, -0.75, p.y) * smoothstep(-4.2, -2.6, p.y);
  vec3 q = p - vec3(0.0, uFace.x * jaw, 0.0);
  // di sekitar mulut kulit mengikuti bibir sepenuhnya, lalu memudar ke pipi, hidung, dan dagu
  vec3 k = p - vec3(4.05, 0.0, 0.0);
  float w = 1.0 - smoothstep(0.95, 1.9, length(k / vec3(0.8, 0.78, 1.25)));
  vec3 up = tjLip(p, vec3(4.1, 0.45, 0.0), uLip.xy), lo = tjLip(p, vec3(4.1, -0.45, 0.0), uLip.zw);
  return mix(q, mix(lo, up, smoothstep(-0.05, 0.05, p.y)), w);
}`

function patchVertex(sh: { vertexShader: string; uniforms: Record<string, unknown> }, face?: FaceUniforms) {
  if (face) Object.assign(sh.uniforms, face)
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vTj;${face ? FACE : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTj = position;${face ? ' transformed = tjFace(position);' : ''}`)
}

/** Mengganti material bawaan model dengan material organ yang lebih hidup. */
export function organMaterial(src: THREE.Material, organ: OrganId, face?: FaceUniforms): THREE.Material {
  if (src.userData.tajwid || !(src instanceof THREE.MeshStandardMaterial)) return src
  if (src.name.startsWith('irisan_')) return sectionMaterial(src, src.name.slice(7), face)
  const look = TISSUE_LOOK[src.name] ?? LOOK[organ]
  const m = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: src.color,
    vertexColors: src.vertexColors,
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
  const lining = src.name === 'mukosa'
  const glass = (organ === 'skin' && !lining) || src.transparent
  m.onBeforeCompile = (sh) => {
    patchVertex(sh, face)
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
        diffuseColor.rgb *= 1.0 + ${look.mottled.toFixed(3)} * (tjNoise(vTj*2.3) + 0.6*tjNoise(vTj*7.0) - 0.8);
        ${look.deep ? `diffuseColor.rgb *= 1.0 - ${look.deep.toFixed(2)} * smoothstep(0.25, 1.7, abs(vTj.z));` : ''}`,
      )
    // sisi dalam organ (terlihat lewat bidang potong) lebih gelap; kulit kaca menguat di tepi (fresnel) dan padat bila opasitas penuh
    f = f.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      ${glass
        ? 'float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.a = mix(clamp(gl_FragColor.a * (0.45 + 2.6 * fr * fr), 0.0, 0.95), 1.0, smoothstep(0.6, 0.98, opacity));'
        : 'if (!gl_FrontFacing) gl_FragColor.rgb *= 0.5;'}`,
    )
    sh.fragmentShader = f
  }
  m.customProgramCacheKey = () => `tj-${organ}-${src.name}-${face ? 1 : 0}`
  return m
}

// ---------- penampang ala atlas ----------
/** Corak tiap jaringan pada bidang potong; p = posisi model, c = warna. */
const PATTERN: Record<string, string> = {
  kulit: 'c *= 0.94 + 0.12 * tjNoise(p * 12.0);',
  lemak: 'float v = abs(tjNoise(p * 6.0) - 0.5) * 2.0; c *= 0.82 + 0.24 * smoothstep(0.0, 0.35, v); h = v;',
  otot: 'float a = tjNoise(vec3(p.x * 16.0 + 3.0 * tjNoise(p * 1.3), p.y * 2.2, 1.0)); c *= 0.74 + 0.44 * a; c = mix(c, vec3(0.86, 0.68, 0.6), 0.3 * smoothstep(0.72, 0.9, a)); h = a;',
  otot_lidah: `vec2 r2 = p.xy - vec2(1.9, -2.3); float an = atan(r2.y, r2.x); float r = length(r2);
    float a = tjNoise(vec3(an * 30.0, r * 1.4, 1.0)) * 0.6 + tjNoise(vec3(an * 74.0, r * 2.6, 4.0)) * 0.4; c *= 0.72 + 0.5 * a; h = a;`,
  mukosa: 'c *= 0.92 + 0.16 * tjNoise(p * 14.0);',
  tulang: 'c *= 0.9 + 0.16 * tjNoise(p * 16.0);',
  sumsum: 'float a = 0.55 * tjNoise(p * 15.0) + 0.45 * tjNoise(p * 34.0); c *= 0.62 + 0.72 * smoothstep(0.25, 0.7, a); h = a;',
  // lipatan otak: pita melingkari korpus kalosum, tiap pita dibelah alur melintang
  otak: `vec2 q = p.xy - vec2(-0.2, 5.2); float wa = tjNoise(p * 0.9) - 0.5, wb = tjNoise(p * 1.9 + 7.0) - 0.5, wc = tjNoise(p * 4.2 + 3.0) - 0.5;
    float r = length(q * vec2(0.86, 1.1)) * 2.05 + 1.9 * wa + 1.3 * wb + 0.35 * wc; float band = floor(r); float fr = abs(fract(r) - 0.5) * 2.0;
    float an = atan(q.y, q.x) * (2.2 + band * 0.85) + band * 2.4 + 2.2 * wb + 1.6 * wa + 0.6 * wc; float fa = abs(fract(an) - 0.5) * 2.0;
    float d1 = (1.0 - fr) * 0.5, d2 = (1.0 - fa) * 0.42 * (0.4 + 0.12 * band);
    float s = smoothstep(0.0, 0.16, min(d1, d2)); c *= mix(0.42, 1.04, s) * (0.96 + 0.1 * tjNoise(p * 9.0)); h = s * 1.4;`,
  kecil: 'float r = length(p.xy - vec2(-2.2, 3.0)); float a = 0.5 + 0.5 * sin(r * 46.0 + 5.0 * tjNoise(p * 2.4)); c *= 0.68 + 0.4 * a; h = a;',
  cairan: 'c *= 0.9 + 0.2 * tjNoise(p * 5.0);',
}
function sectionMaterial(src: THREE.MeshStandardMaterial, tissue: string, face?: FaceUniforms) {
  const m = new THREE.MeshStandardMaterial({ name: src.name, color: src.color, roughness: 0.66, envMapIntensity: 0.6 })
  m.userData.tajwid = true
  m.onBeforeCompile = (sh) => {
    patchVertex(sh, face)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTj;\n${NOISE}\nfloat tjH = 0.0;\nvec3 tjCut(vec3 c, vec3 p){ float h = 0.0; ${PATTERN[tissue] ?? 'c *= 0.93 + 0.14 * tjNoise(p * 10.0);'} tjH = h; return c; }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = 0.88 * tjCut(diffuseColor.rgb, vec3(vTj.xy, 0.0));')
      // relief halus dari corak: irisan terasa basah & bertekstur, bukan bidang rata
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - vec3(dFdx(tjH), dFdy(tjH), 0.0) * 0.55);')
  }
  m.customProgramCacheKey = () => `tj-irisan-${tissue}-${face ? 1 : 0}`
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
