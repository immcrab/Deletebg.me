import type { RemovalProgress } from '../lib/remover'
import type { Job } from '../types'
import { CpuIcon, ImageIcon, LockIcon } from './Icons'

type ProcessingViewProps = {
  job: Job
  progress: RemovalProgress
  onCancel: () => void
}

export function ProcessingView({ job, progress, onCancel }: ProcessingViewProps) {
  const isDownloading = progress.phase === 'download'

  return (
    <section className="workspace" aria-busy="true">
      <div className="container">
        <div className="workspace-head">
          <span className="eyebrow">Working locally</span>
          <span className="workspace-chip">
            <span className="live-dot" />
            Your image is not being uploaded
          </span>
        </div>

        <div className="processing">
          <div className="processing__preview">
            <div className="processing__grid" aria-hidden="true" />
            <img
              className="processing__image"
              src={job.url}
              alt={`Original image: ${job.file.name}`}
            />
            <span className="processing__badge">
              <CpuIcon />
              On-device inference
            </span>
            <div className="processing__scan" aria-hidden="true" />
          </div>

          <div className="processing__panel">
            <span className="eyebrow">
              <span className="live-dot" />
              {isDownloading ? 'Engine setup' : 'Cutting out'}
            </span>

            <h1>{isDownloading ? 'Waking up the AI.' : 'Deleting the background.'}</h1>

            <p className="processing__lead">
              {isDownloading
                ? 'The model downloads on first use, then your browser caches it for next time. Your photo is already on your device and stays there.'
                : 'The model is tracing your subject and cleaning up the edges. All of this happens locally, on your device.'}
            </p>

            <div className="file-chip">
              <ImageIcon />
              <span className="file-chip__name">{job.file.name}</span>
              <span className="file-chip__dims">
                {job.width} &times; {job.height}
              </span>
            </div>

            <div className="progress-block">
              <div className="progress-label">
                <span>{progress.title}</span>
                <b>{progress.percent === null ? 'Working' : `${progress.percent}%`}</b>
              </div>

              <div
                className={`progress-track${progress.percent === null ? ' is-indeterminate' : ''}`}
                role="progressbar"
                aria-label={progress.title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent ?? undefined}
              >
                <div
                  className="progress-fill"
                  style={progress.percent === null ? undefined : { width: `${progress.percent}%` }}
                />
              </div>

              <p className="progress-detail">{progress.detail}</p>
            </div>

            <div className="processing__actions">
              <button type="button" className="btn btn-ghost" onClick={onCancel}>
                Cancel
              </button>
            </div>

            <p className="processing__privacy">
              <LockIcon />
              <span>
                No uploads. No accounts. The model comes to your browser — your photo never
                leaves it.
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
