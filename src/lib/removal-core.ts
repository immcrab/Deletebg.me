import type { Config } from '@imgly/background-removal'
import type { RawProgress } from './removal-protocol'

export type RemovalOptions = {
  publicPath: string
  onProgress?: (progress: RawProgress) => void
}

/**
 * Runs the open-source IS-Net model locally with IMG.LY's browser runtime.
 * The model and WASM files are served from this app's own /imgly directory,
 * so no third-party service is contacted at runtime.
 */
export async function runRemoval(file: Blob, options: RemovalOptions): Promise<Blob> {
  const { removeBackground } = await import('@imgly/background-removal')

  const config: Config = {
    publicPath: options.publicPath,
    model: 'isnet_fp16',
    // The build strips the WebGPU/JSEP runtime, so pin the CPU/WASM path.
    device: 'cpu',
    output: { format: 'image/png' },
  }

  if (options.onProgress) {
    config.progress = (key, current, total) => {
      options.onProgress?.({ key, current, total })
    }
  }

  return removeBackground(file, config)
}
