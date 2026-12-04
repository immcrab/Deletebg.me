import { runRemoval } from './removal-core'
import type { RemovalWorkerMessage, StartRemovalRequest } from './removal-protocol'

type WorkerScope = {
  onmessage: ((event: MessageEvent<StartRemovalRequest>) => void) | null
  postMessage: (message: RemovalWorkerMessage) => void
}

const scope = self as unknown as WorkerScope

scope.onmessage = (event) => {
  const request = event.data
  if (!request || request.type !== 'start') return

  void (async () => {
    try {
      const blob = await runRemoval(request.file, {
        publicPath: request.publicPath,
        model: request.model,
        onProgress: (progress) => {
          scope.postMessage({ type: 'progress', id: request.id, ...progress })
        },
      })

      scope.postMessage({ type: 'done', id: request.id, blob })
    } catch (error) {
      scope.postMessage({
        type: 'error',
        id: request.id,
        message: error instanceof Error ? error.message : 'The local AI engine failed.',
      })
    }
  })()
}
