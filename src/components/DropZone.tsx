import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { ArrowRightIcon, ImageIcon, UploadIcon } from './Icons'

type DropZoneProps = {
  onFile: (file: File) => void
  onBrowse: () => void
}

export function DropZone({ onFile, onBrowse }: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const dragDepth = useRef(0)

  const handleDragEnter = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    dragDepth.current += 1
    setIsDragging(true)
  }

  const handleDragOver = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepth.current = 0
    setIsDragging(false)

    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <button
      type="button"
      className={`dropzone${isDragging ? ' is-dragging' : ''}`}
      onClick={onBrowse}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onDragEnd={() => {
        dragDepth.current = 0
        setIsDragging(false)
      }}
      aria-label="Upload an image to delete its background"
    >
      <span className="dropzone__glow" aria-hidden="true" />
      <span className="dropzone__icon">
        <UploadIcon />
      </span>

      <span className="dropzone__title">
        {isDragging ? (
          <>Drop it. We&rsquo;ll take it from here.</>
        ) : (
          <>
            Drop a photo to <em>delete its background</em>
          </>
        )}
      </span>

      <span className="dropzone__hint">
        or click to browse &middot; PNG, JPG, WebP, AVIF, GIF, BMP &middot; up to 30 MB
      </span>

      <span className="dropzone__cta">
        Choose an image
        <ArrowRightIcon />
      </span>

      <span className="dropzone__paste">
        <ImageIcon />
        Pasting a screenshot works too
      </span>
    </button>
  )
}
