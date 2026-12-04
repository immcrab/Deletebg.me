export type RawProgress = {
  key: string
  current: number
  total: number
}

export type RemovalModel = 'isnet' | 'isnet_fp16' | 'isnet_quint8'

export type StartRemovalRequest = {
  type: 'start'
  id: number
  file: File
  publicPath: string
  model: RemovalModel
}

export type RemovalWorkerMessage =
  | { type: 'progress'; id: number; key: string; current: number; total: number }
  | { type: 'done'; id: number; blob: Blob }
  | { type: 'error'; id: number; message: string }
