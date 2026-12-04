import { formatBytes } from './files'
import type { RawProgress, RemovalModel, RemovalWorkerMessage } from './removal-protocol'

export type RemovalProgress = {
  phase: 'download' | 'processing'
  title: string
  percent: number | null
  detail: string
}

type PendingJob = {
  id: number
  resolve: (blob: Blob) => void
  reject: (error: Error) => void
  onProgress: (progress: RemovalProgress) => void
}

const COMPUTE_STAGES: Record<string, { title: string; detail: string }> = {
  'compute:decode': {
    title: 'Reading your image',
    detail: 'Keeping every pixel on this device',
  },
  'compute:inference': {
    title: 'Finding your subject',
    detail: 'The model is tracing the main subject locally',
  },
  'compute:mask': {
    title: 'Refining the edges',
    detail: 'Cleaning up hair, fur and fine detail',
  },
  'compute:encode': {
    title: 'Building your PNG',
    detail: 'Preserving the transparent background',
  },
}

function describeProgress(progress: RawProgress): RemovalProgress {
  if (progress.key.startsWith('fetch:')) {
    const asset = progress.key.slice('fetch:'.length)
    const isModel = asset.includes('/models/')
    const percent =
      progress.total > 0
        ? Math.max(0, Math.min(100, Math.round((progress.current / progress.total) * 100)))
        : null

    return {
      phase: 'download',
      title: isModel ? 'Downloading the AI model' : 'Warming up the AI engine',
      percent,
      detail: isModel
        ? `${formatBytes(progress.current)} of ${formatBytes(progress.total)} · one-time download, cached for next time`
        : 'Preparing on-device inference',
    }
  }

  const stage = COMPUTE_STAGES[progress.key]
  return {
    phase: 'processing',
    title: stage?.title ?? 'Deleting the background',
    percent: null,
    detail: stage?.detail ?? 'Running locally on your device',
  }
}

/**
 * A small client for the removal worker. It keeps the model session warm
 * between images and can cancel an in-flight run by terminating the worker.
 */
export class Remover {
  private worker: Worker | null = null
  private pending: PendingJob | null = null
  private model: RemovalModel | null = null
  private nextId = 1

  remove(
    file: File,
    publicPath: string,
    model: RemovalModel,
    onProgress: (progress: RemovalProgress) => void,
  ): Promise<Blob> {
    if (this.pending) {
      return Promise.reject(new Error('A cutout is already in progress.'))
    }

    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      return Promise.reject(
        new Error('This browser cannot run the on-device worker. Try a newer browser.'),
      )
    }

    const id = this.nextId++

    // A worker keeps its ONNX session warm. Switching models must start a fresh
    // worker, otherwise both sets of weights stay resident at once.
    if (this.model !== model) {
      this.terminateWorker()
      this.model = model
    }

    try {
      const worker = this.ensureWorker()

      return new Promise<Blob>((resolve, reject) => {
        this.pending = { id, resolve, reject, onProgress }

        try {
          worker.postMessage({ type: 'start', id, file, publicPath, model })
        } catch (error) {
          this.pending = null
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      })
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }

  isBusy(): boolean {
    return this.pending !== null
  }

  cancel(): void {
    this.terminateWorker()
    const job = this.pending
    this.pending = null
    job?.reject(new DOMException('Cancelled', 'AbortError'))
  }

  dispose(): void {
    this.cancel()
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker

    const worker = new Worker(new URL('./removal.worker.ts', import.meta.url), {
      type: 'module',
    })

    worker.onmessage = (event: MessageEvent<RemovalWorkerMessage>) => this.receive(event.data)
    worker.onerror = (event) => {
      event.preventDefault()
      this.failPending(new Error(event.message || 'The local AI engine failed to start.'))
      this.terminateWorker()
    }

    this.worker = worker
    return worker
  }

  private receive(message: RemovalWorkerMessage): void {
    const job = this.pending
    if (!job || job.id !== message.id) return

    if (message.type === 'progress') {
      job.onProgress(describeProgress(message))
      return
    }

    this.pending = null

    if (message.type === 'done') {
      job.resolve(message.blob)
    } else {
      // A failed engine can cache its own broken state inside the worker.
      // Start fresh on the next attempt instead of stranding the retry.
      this.terminateWorker()
      job.reject(new Error(message.message))
    }
  }

  private failPending(error: Error): void {
    const job = this.pending
    this.pending = null
    job?.reject(error)
  }

  private terminateWorker(): void {
    this.model = null
    if (!this.worker) return
    this.worker.onmessage = null
    this.worker.onerror = null
    this.worker.terminate()
    this.worker = null
  }
}
