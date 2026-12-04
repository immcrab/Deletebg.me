import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// These headers let the ONNX runtime use SharedArrayBuffer for multi-threaded
// inference. Everything the app loads (including the model) is same-origin.
const crossOriginIsolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// removal-core.ts pins the CPU/WASM runtime, so the WebGPU/JSEP assets are
// never requested. Keep their large binary and JS chunks out of the build.
const dropUnusedOrtBundles = (): Plugin => ({
  name: 'drop-unused-ort-bundles',
  apply: 'build',
  generateBundle(_options, bundle) {
    for (const fileName of Object.keys(bundle)) {
      if (
        fileName.includes('ort-wasm-simd-threaded.jsep') ||
        fileName.includes('ort.webgpu.bundle')
      ) {
        delete bundle[fileName]
      }
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths keep the build working both at a custom domain root
  // and under a GitHub Pages project path (/<repo>/).
  base: './',
  plugins: [react(), dropUnusedOrtBundles()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    headers: crossOriginIsolationHeaders,
  },
  preview: {
    port: 3000,
    strictPort: true,
    headers: crossOriginIsolationHeaders,
  },
  worker: {
    format: 'es',
  },
})
