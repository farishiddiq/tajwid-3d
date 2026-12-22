import { Timeline } from '../engine/timeline'

export type CameraPreset = 'oblique' | 'side' | 'front' | 'top' | 'inside'

export const CAMERA_PRESETS: Record<CameraPreset, { label: string; position: [number, number, number]; target: [number, number, number] }> = {
  // sudut 3/4: penampang sagital + volume organ di sisi kiri sama-sama terlihat
  oblique: { label: '3/4', position: [11.4, 5.6, 19.4], target: [0.4, 0.9, -0.6] },
  side: { label: 'Samping', position: [0.4, 0.9, 23.2], target: [0.4, 0.9, -0.5] },
  front: { label: 'Depan', position: [23.4, 1.6, 4.2], target: [0.6, 1.0, -0.6] },
  top: { label: 'Atas', position: [0.2, 20, 1.6], target: [0.2, 0.4, -1.2] },
  inside: { label: 'Dalam mulut', position: [3.0, 0.95, -0.3], target: [-0.6, 0.95, -0.45] },
}

/** "Dalam mulut" pada kepala terpotong: dari dekat bidang potong, agar lidah, langit-langit, dan tenggorokan terlihat sekaligus. */
const INSIDE_CUT = { label: 'Dalam mulut', position: [5.0, 1.6, 5.6], target: [0.9, 0.6, -0.6] } satisfies (typeof CAMERA_PRESETS)['inside']

export const presetView = (preset: CameraPreset, cut: boolean) => (preset === 'inside' && cut ? INSIDE_CUT : CAMERA_PRESETS[preset])

export const DEFAULT_PRESET: CameraPreset = 'oblique'

/** Kamera bersama untuk mode bandingkan (dua viewer tersinkron). */
export class CameraSync {
  position: [number, number, number] = [...CAMERA_PRESETS[DEFAULT_PRESET].position]
  target: [number, number, number] = [...CAMERA_PRESETS[DEFAULT_PRESET].target]
  version = 0
  source = ''
  write(source: string, p: { x: number; y: number; z: number }, t: { x: number; y: number; z: number }) {
    this.position = [p.x, p.y, p.z]
    this.target = [t.x, t.y, t.z]
    this.source = source
    this.version++
  }
}

let idCounter = 0

/** Pengendali satu viewer: timeline + permintaan kamera. */
export class ViewerController {
  id = `v${++idCounter}`
  timeline = new Timeline()
  cameraRequest: { preset: CameraPreset; nonce: number } = { preset: DEFAULT_PRESET, nonce: 0 }
  private camListeners = new Set<() => void>()

  setPreset(preset: CameraPreset) {
    this.cameraRequest = { preset, nonce: this.cameraRequest.nonce + 1 }
    for (const l of this.camListeners) l()
  }

  onCamera(fn: () => void) {
    this.camListeners.add(fn)
    return () => {
      this.camListeners.delete(fn)
    }
  }
}
