export type RawProgress = {
  key: string
  current: number
  total: number
}

export type StartRemovalRequest = {
  type: 'start'
  id: number
  file: File
  publicPath: string
}

export type RemovalWorkerMessage =
  | { type: 'progress'; id: number; key: string; current: number; total: number }
  | { type: 'done'; id: number; blob: Blob }
  | { type: 'error'; id: number; message: string }
