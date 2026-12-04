import type { QualityId } from './lib/qualities'

export type Job = {
  file: File
  url: string
  width: number
  height: number
}

export type RemovalResult = {
  url: string
  size: number
  elapsedMs: number
  modelId: QualityId
}
