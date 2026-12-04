import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatBytes, formatDuration } from '../lib/files'
import { approximateMegabytes, getQuality } from '../lib/qualities'
import type { Job, RemovalResult } from '../types'
import { CompareIcon, DownloadIcon, LockIcon, PlusIcon, SparkIcon } from './Icons'

type ResultViewProps = {
  job: Job
  result: RemovalResult
  onDownload: () => void
  onBrowse: () => void
  otherModelLabel: string
  otherModelDownloadBytes: number
  onTryOtherModel: () => void
}

const COMPACT_FRAME_WIDTH = 200

export function ResultView({
  job,
  result,
  onDownload,
  onBrowse,
  otherModelLabel,
  otherModelDownloadBytes,
  onTryOtherModel,
}: ResultViewProps) {
  const [split, setSplit] = useState(50)
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [stage, setStage] = useState({ width: 0, height: 0 })

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useLayoutEffect(() => {
    const node = stageRef.current
    if (!node) return

    const apply = (width: number, height: number) => {
      setStage((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      )
    }

    // ResizeObserver only reports after a frame, so take one initial measurement.
    const measure = () => {
      const rect = node.getBoundingClientRect()
      const styles = getComputedStyle(node)
      const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0)
      const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0)

      apply(Math.max(0, rect.width - padX), Math.max(0, rect.height - padY))
    }

    measure()

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) apply(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  const aspect = job.width > 0 && job.height > 0 ? job.width / job.height : 1
  const hasStage = stage.width > 0 && stage.height > 0
  const frameWidth = hasStage
    ? Math.max(1, Math.floor(Math.min(stage.width, stage.height * aspect)))
    : 0
  const frameHeight = hasStage
    ? Math.max(1, Math.floor(Math.min(stage.height, stage.width / aspect)))
    : 0
  const compact = frameWidth > 0 && frameWidth < COMPACT_FRAME_WIDTH

  return (
    <section className="result" aria-labelledby="result-title">
      <p className="visually-hidden" role="status">
        Background removed. Your transparent PNG is ready to download.
      </p>

      <div className="container">
        <div className="result-head">
          <div>
            <span className="eyebrow">
              <span className="live-dot" />
              Cutout ready
            </span>
            <h1 id="result-title" ref={headingRef} tabIndex={-1}>
              Background <span>deleted.</span>
            </h1>
          </div>
          <p className="result-sub">Drag the handle to compare. The download keeps the transparency.</p>
        </div>

        <div className="result-grid">
          <div className="compare-card">
            <div className={`compare${compact ? ' compare--compact' : ''}`} ref={stageRef}>
              {compact ? (
                <div className="compare__legend" aria-hidden="true">
                  <span className="compare__tag">Original</span>
                  <span className="compare__tag">Cutout</span>
                </div>
              ) : null}

              <div
                className="compare__frame checker"
                style={{ width: `${frameWidth}px`, height: `${frameHeight}px` }}
              >
                <img
                  className="compare__img"
                  src={job.url}
                  alt={`Original image: ${job.file.name}`}
                  draggable={false}
                />

                <div
                  className="compare__after checker"
                  style={{ clipPath: `inset(0 0 0 ${split}%)` }}
                >
                  <img
                    className="compare__img"
                    src={result.url}
                    alt={`Background removed: ${job.file.name}`}
                    draggable={false}
                  />
                </div>

                {!compact && split < 100 ? (
                  <span className="compare__tag compare__tag--left" aria-hidden="true">
                    Original
                  </span>
                ) : null}
                {!compact && split > 0 ? (
                  <span className="compare__tag compare__tag--right" aria-hidden="true">
                    Cutout
                  </span>
                ) : null}

                <div className="compare__divider" style={{ left: `${split}%` }} aria-hidden="true">
                  <span className="compare__handle">
                    <CompareIcon />
                  </span>
                </div>

                <input
                  className="compare__range"
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(event) => setSplit(event.currentTarget.valueAsNumber)}
                  aria-label="Compare the original and the cutout"
                  aria-valuetext={`Divider at ${split} percent`}
                />
              </div>
            </div>

            <div className="compare__meta">
              <span>{job.file.name}</span>
              <span>
                {job.width} &times; {job.height} px
              </span>
            </div>
          </div>

          <aside className="export-card" aria-label="Download the cutout">
            <div className="export-thumb checker checker--sm">
              <img src={result.url} alt="" />
            </div>

            <span className="eyebrow">Export</span>
            <h2>Transparent PNG</h2>
            <p>
              The background is gone for good. The alpha channel is intact, so the cutout drops
              cleanly onto any color.
            </p>

            <div className="export-actions">
              <button type="button" className="btn btn-primary" onClick={onDownload}>
                <DownloadIcon />
                <span>Download PNG</span>
              </button>
              <p className="export-note">Free &middot; no watermark &middot; original resolution</p>

              <button type="button" className="btn btn-secondary" onClick={onBrowse}>
                <PlusIcon />
                <span>Remove another</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={onTryOtherModel}
                aria-label={`Try the ${otherModelLabel} model on this photo; first run downloads ${approximateMegabytes(otherModelDownloadBytes)}`}
              >
                <SparkIcon />
                <span>
                  Try {otherModelLabel} ({approximateMegabytes(otherModelDownloadBytes)})
                </span>
              </button>
            </div>

            <dl className="detail-list">
              <div>
                <dt>Dimensions</dt>
                <dd>
                  {job.width} &times; {job.height}
                </dd>
              </div>
              <div>
                <dt>PNG size</dt>
                <dd>{formatBytes(result.size)}</dd>
              </div>
              <div>
                <dt>Processed in</dt>
                <dd>{formatDuration(result.elapsedMs)}</dd>
              </div>
              <div>
                <dt>Model</dt>
                <dd>{getQuality(result.modelId).label}</dd>
              </div>
            </dl>

            <p className="export-privacy">
              <LockIcon />
              <span>Processed on your device. Nothing was uploaded.</span>
            </p>
          </aside>
        </div>
      </div>
    </section>
  )
}
