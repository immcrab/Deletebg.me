import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { DropZone } from './components/DropZone'
import { ProcessingView } from './components/ProcessingView'
import { QualityPicker } from './components/QualityPicker'
import { ResultView } from './components/ResultView'
import {
  AlertIcon,
  BrandMark,
  CloseIcon,
  CpuIcon,
  DownloadIcon,
  LockIcon,
  SparkIcon,
  UploadIcon,
} from './components/Icons'
import { FILE_ACCEPT, fileBaseName, formatBytes, loadImage, validateFile } from './lib/files'
import { DEFAULT_QUALITY, QUALITIES, getQuality, type Quality, type QualityId } from './lib/qualities'
import { Remover, type RemovalProgress } from './lib/remover'
import type { Job, RemovalResult } from './types'

const QUALITY_STORAGE_KEY = 'deletebg.quality'

function readStoredQuality(): QualityId {
  try {
    const stored = window.localStorage.getItem(QUALITY_STORAGE_KEY)
    if (stored && QUALITIES.some((option) => option.id === stored)) {
      return stored as QualityId
    }
  } catch {
    // Storage can be blocked in private modes; fall back to the default.
  }

  return DEFAULT_QUALITY
}

const INITIAL_PROGRESS: RemovalProgress = {
  phase: 'download',
  title: 'Preparing the on-device engine',
  percent: null,
  detail: 'Everything happens in your browser',
}

type Phase = 'idle' | 'working' | 'result'

type ResultSnapshot = {
  job: Job
  result: RemovalResult
  qualityId: QualityId
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [job, setJob] = useState<Job | null>(null)
  const [result, setResult] = useState<RemovalResult | null>(null)
  const [progress, setProgress] = useState<RemovalProgress>(INITIAL_PROGRESS)
  const [error, setError] = useState<string | null>(null)
  const [qualityId, setQualityId] = useState<QualityId>(readStoredQuality)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const removerRef = useRef<Remover | null>(null)
  const originalUrlRef = useRef<string | null>(null)
  const resultUrlRef = useRef<string | null>(null)
  const runRef = useRef(0)
  const rerunSnapshotRef = useRef<ResultSnapshot | null>(null)

  const quality = getQuality(qualityId)

  useEffect(() => {
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, qualityId)
    } catch {
      // Remembering the choice is a nicety; never let blocked storage break a cutout.
    }
  }, [qualityId])

  const getRemover = useCallback(() => {
    if (!removerRef.current) removerRef.current = new Remover()
    return removerRef.current
  }, [])

  const clearUrls = useCallback(() => {
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current)
      originalUrlRef.current = null
    }
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current)
      resultUrlRef.current = null
    }
  }, [])

  const resetWorkspace = useCallback(() => {
    runRef.current += 1
    removerRef.current?.cancel()
    rerunSnapshotRef.current = null
    clearUrls()
    setJob(null)
    setResult(null)
    setProgress(INITIAL_PROGRESS)
    setPhase('idle')
    setError(null)
  }, [clearUrls])

  const restoreRerun = useCallback((snapshot: ResultSnapshot) => {
    rerunSnapshotRef.current = null
    setJob(snapshot.job)
    setResult(snapshot.result)
    setQualityId(snapshot.qualityId)
    setProgress(INITIAL_PROGRESS)
    setPhase('result')
  }, [])

  const begin = useCallback(
    async (file: File) => {
      const invalid = validateFile(file)
      if (invalid) {
        setError(invalid)
        return
      }

      setError(null)
      rerunSnapshotRef.current = null

      if (removerRef.current?.isBusy()) {
        removerRef.current.cancel()
      }

      const runId = ++runRef.current

      let image: Awaited<ReturnType<typeof loadImage>>
      try {
        image = await loadImage(file)
      } catch (loadError) {
        if (runRef.current === runId) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "That image couldn't be opened. Try another file.",
          )
        }
        return
      }

      if (runRef.current !== runId) {
        URL.revokeObjectURL(image.url)
        return
      }

      const previousOriginal = originalUrlRef.current
      const previousResult = resultUrlRef.current
      originalUrlRef.current = image.url
      resultUrlRef.current = null

      setJob({ file, url: image.url, width: image.width, height: image.height })
      setResult(null)
      setProgress(INITIAL_PROGRESS)
      setPhase('working')

      if (previousOriginal) URL.revokeObjectURL(previousOriginal)
      if (previousResult) URL.revokeObjectURL(previousResult)

      const startedAt = performance.now()
      const publicPath = new URL('imgly/', document.baseURI).href

      try {
        const blob = await getRemover().remove(file, publicPath, quality.model, (update) => {
          if (runRef.current === runId) setProgress(update)
        })

        if (runRef.current !== runId) return

        const resultUrl = URL.createObjectURL(blob)
        resultUrlRef.current = resultUrl
        setResult({
          url: resultUrl,
          size: blob.size,
          elapsedMs: performance.now() - startedAt,
          modelId: quality.id,
        })
        setPhase('result')
      } catch (runError) {
        if (runRef.current !== runId) return

        setPhase('idle')
        setJob(null)
        setError(friendlyError(runError))

        if (originalUrlRef.current) {
          URL.revokeObjectURL(originalUrlRef.current)
          originalUrlRef.current = null
        }
      }
    },
    [getRemover, quality],
  )

  const onBrowse = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const resultQuality = result ? getQuality(result.modelId) : quality
  const otherQuality = getQuality(resultQuality.id === 'balanced' ? 'maximum' : 'balanced')

  const onTryOtherModel = useCallback(() => {
    if (!job || !result || phase !== 'result') return
    if (removerRef.current?.isBusy()) return

    const snapshot: ResultSnapshot = { job, result, qualityId: result.modelId }
    rerunSnapshotRef.current = snapshot
    const runId = ++runRef.current
    setError(null)
    setProgress(INITIAL_PROGRESS)
    setPhase('working')

    const startedAt = performance.now()
    const publicPath = new URL('imgly/', document.baseURI).href

    void (async () => {
      try {
        const blob = await getRemover().remove(
          job.file,
          publicPath,
          otherQuality.model,
          (update) => {
            if (runRef.current === runId) setProgress(update)
          },
        )

        if (runRef.current !== runId) return

        const nextUrl = URL.createObjectURL(blob)
        const previousResultUrl = resultUrlRef.current
        resultUrlRef.current = nextUrl
        rerunSnapshotRef.current = null
        setResult({
          url: nextUrl,
          size: blob.size,
          elapsedMs: performance.now() - startedAt,
          modelId: otherQuality.id,
        })
        setQualityId(otherQuality.id)
        setPhase('result')
        if (previousResultUrl) URL.revokeObjectURL(previousResultUrl)
      } catch (runError) {
        if (runRef.current !== runId) return
        restoreRerun(snapshot)
        setError(friendlyError(runError))
      }
    })()
  }, [getRemover, job, result, phase, otherQuality, restoreRerun])

  const cancelRun = useCallback(() => {
    const snapshot = rerunSnapshotRef.current
    if (!snapshot) {
      resetWorkspace()
      return
    }

    runRef.current += 1
    removerRef.current?.cancel()
    restoreRerun(snapshot)
    setError(null)
  }, [resetWorkspace, restoreRerun])

  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) void begin(file)
  }

  const onDownload = useCallback(() => {
    if (!job || !result) return

    const link = document.createElement('a')
    link.href = result.url
    link.download = `${fileBaseName(job.file.name)}-nobg.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [job, result])

  useEffect(() => {
    if (error) window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [error])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [phase])

  useEffect(() => {
    if (phase === 'working') return

    const onPaste = (event: ClipboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      const imageItem = Array.from(event.clipboardData?.items ?? []).find(
        (item) => item.kind === 'file' && item.type.startsWith('image/'),
      )
      const file = imageItem?.getAsFile()
      if (!file) return

      event.preventDefault()
      void begin(file)
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [begin, phase])

  useEffect(() => {
    const onDragOver = (event: DragEvent) => {
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }

    const onDrop = (event: DragEvent) => {
      event.preventDefault()
      if (phase === 'working') return

      const file = event.dataTransfer?.files[0]
      if (file) void begin(file)
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [begin, phase])

  useEffect(() => {
    return () => {
      runRef.current += 1
      removerRef.current?.dispose()
      if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current)
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current)
      originalUrlRef.current = null
      resultUrlRef.current = null
    }
  }, [])

  return (
    <>
      <Header />

      <input
        ref={fileInputRef}
        className="visually-hidden"
        type="file"
        accept={FILE_ACCEPT}
        onChange={onFileInput}
        tabIndex={-1}
        aria-hidden="true"
      />

      <main>
        {error ? (
          <div className="container error-wrap">
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          </div>
        ) : null}

        {phase === 'working' && job ? (
          <ProcessingView job={job} progress={progress} onCancel={cancelRun} />
        ) : phase === 'result' && job && result ? (
          <ResultView
            job={job}
            result={result}
            onDownload={onDownload}
            onBrowse={onBrowse}
            otherModelLabel={otherQuality.label}
            otherModelDownloadBytes={otherQuality.downloadBytes}
            onTryOtherModel={onTryOtherModel}
          />
        ) : (
          <Landing
            onFile={(file) => void begin(file)}
            onBrowse={onBrowse}
            quality={quality}
            onQualityChange={setQualityId}
          />
        )}
      </main>

      <SiteFooter />
    </>
  )
}

function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="brand" aria-label="deletebg.me">
          <BrandMark />
          <span className="brand-word">
            deletebg<span>.me</span>
          </span>
        </div>

        <span className="local-pill">
          <LockIcon />
          100% on-device
        </span>
      </div>
    </header>
  )
}

function ErrorBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div className="error-banner" role="alert">
      <AlertIcon />
      <p>{message}</p>
      <button type="button" className="icon-button" onClick={onDismiss} aria-label="Dismiss error">
        <CloseIcon />
      </button>
    </div>
  )
}

function Landing({
  onFile,
  onBrowse,
  quality,
  onQualityChange,
}: {
  onFile: (file: File) => void
  onBrowse: () => void
  quality: Quality
  onQualityChange: (id: QualityId) => void
}) {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-inner">
          <span className="hero-badge">
            <span className="pulse-dot" />
            Free forever &middot; no uploads &middot; no account
          </span>

          <h1 className="hero-title" id="hero-title">
            Delete the background.
            <br />
            <span className="accent">Keep the photo.</span>
          </h1>

          <p className="hero-sub">
            A free background remover that runs entirely in your browser. Drop a photo, get a
            clean transparent PNG &mdash; nothing is uploaded, and there&rsquo;s nothing to sign up
            for.
          </p>

          <QualityPicker value={quality} onChange={onQualityChange} />

          <div className="dropzone-wrap">
            <DropZone onFile={onFile} onBrowse={onBrowse} />
          </div>

          <ul className="trust-row" aria-label="What makes deletebg different">
            <li>
              <CpuIcon />
              On-device AI
            </li>
            <li>
              <LockIcon />
              Zero uploads
            </li>
            <li>
              <DownloadIcon />
              Free PNG
            </li>
          </ul>

          <p className="model-note">
            <CpuIcon />
            <span>
              First run downloads the {quality.label} model ({formatBytes(quality.downloadBytes)})
              once; your browser caches it for next time.
            </span>
          </p>
        </div>
      </section>

      <HowItWorks />
    </>
  )
}

function HowItWorks() {
  return (
    <section className="how" aria-labelledby="how-title">
      <div className="container">
        <div className="how-head">
          <div>
            <span className="eyebrow">How it works</span>
            <h2 className="how-title" id="how-title">
              One image in.
              <br />
              One clean PNG out.
            </h2>
          </div>
          <p className="how-copy">
            No queue, no credits, no watermark. Just your device doing the work.
          </p>
        </div>

        <div className="how-grid">
          <article className="step">
            <span className="step__num">01</span>
            <span className="step__icon">
              <UploadIcon />
            </span>
            <h3>Drop a photo</h3>
            <p>
              Any PNG, JPG, WebP, AVIF, GIF or BMP up to 30 MB &mdash; straight from your files or
              your clipboard.
            </p>
          </article>

          <article className="step">
            <span className="step__num">02</span>
            <span className="step__icon">
              <SparkIcon />
            </span>
            <h3>The model cuts out</h3>
            <p>
              An open-source segmentation model runs inside a web worker and traces the subject.
              The first run fetches the model you picked once; your browser caches it for next
              time.
            </p>
          </article>

          <article className="step">
            <span className="step__num">03</span>
            <span className="step__icon">
              <DownloadIcon />
            </span>
            <h3>Download the PNG</h3>
            <p>
              Full resolution, real alpha channel. No watermark, no sign-up, no little
              &ldquo;upgrade&rdquo; button.
            </p>
          </article>
        </div>

        <div className="privacy-card">
          <div className="privacy-card__content">
            <span className="eyebrow">Privacy, by design</span>
            <h3>Your photo never leaves this tab.</h3>
            <p>
              The cutout model is served by this site and runs locally in your browser. There is
              no backend, no account and no analytics. Your images are never uploaded, stored or
              sent anywhere.
            </p>
          </div>

          <div className="receipt" aria-label="Local processing summary">
            <div className="receipt__row">
              <span>image uploads</span>
              <b>0</b>
            </div>
            <div className="receipt__row">
              <span>accounts</span>
              <b>0</b>
            </div>
            <div className="receipt__row">
              <span>trackers</span>
              <b>0</b>
            </div>
            <div className="receipt__row">
              <span>price</span>
              <b>free</b>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <BrandMark />
          <span>deletebg.me</span>
        </div>
        <p className="footer-line">Free forever. Runs on your device.</p>
        <p className="footer-credit">
          Cutout engine:{' '}
          <a
            href="https://github.com/imgly/background-removal-js"
            target="_blank"
            rel="noreferrer"
          >
            background-removal-js
          </a>{' '}
          by IMG.LY &middot; AGPL-3.0
        </p>
      </div>
    </footer>
  )
}

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)

  if (/abort|cancel/i.test(message)) {
    return 'The cutout was cancelled. Your image never left your device.'
  }

  if (/memory|alloc|buffer|too large|rangeerror/i.test(message)) {
    return "This image is too large for your browser's available memory. Try a smaller image."
  }

  if (/on-device worker|newer browser/i.test(message)) {
    return "This browser can't run the on-device engine. Try the latest Chrome, Edge, Firefox or Safari."
  }

  if (/fetch|network|resource|engine|session|model|load|404/i.test(message)) {
    return "The local AI model couldn't be loaded. Check your connection and try again; reload the page if it keeps happening. Your image was never uploaded."
  }

  return 'Something went wrong while deleting the background. Your image stayed on your device. Please try again.'
}
