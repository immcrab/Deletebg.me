import type { RemovalModel } from './removal-protocol'

export type QualityId = 'balanced' | 'maximum'

export type Quality = {
  id: QualityId
  label: string
  model: RemovalModel
  /** Bytes fetched on first use: the model plus the CPU ONNX runtime. */
  downloadBytes: number
  blurb: string
  note: string
}

// The sizes come from the self-hosted manifest in public/imgly/resources.json.
// Every quality shares the same ~11.8 MB WASM runtime; only the model differs.
const RUNTIME_BYTES = 11_819_815 + 25_539

export const QUALITIES: readonly Quality[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    model: 'isnet_fp16',
    downloadBytes: 88_152_708 + RUNTIME_BYTES,
    blurb: 'Recommended',
    note: 'Smallest download with the same cutout.',
  },
  {
    id: 'maximum',
    label: 'Maximum',
    model: 'isnet',
    downloadBytes: 176_149_806 + RUNTIME_BYTES,
    blurb: 'Uncompressed weights',
    note: 'Same cutout as Balanced in our tests; uses more memory.',
  },
]

export const DEFAULT_QUALITY: QualityId = 'balanced'

export function getQuality(id: QualityId): Quality {
  return QUALITIES.find((quality) => quality.id === id) ?? QUALITIES[0]!
}

export function approximateMegabytes(bytes: number): string {
  return `${Math.round(bytes / 1_000_000)} MB`
}
