export const MAX_FILE_BYTES = 30 * 1024 * 1024

export const ACCEPTED_FILE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
] as const

export const FILE_ACCEPT = ACCEPTED_FILE_TYPES.join(',')

const EXTENSION_PATTERN = /\.(png|jpe?g|webp|avif|gif|bmp)$/i

export function validateFile(file: File): string | null {
  const looksLikeHeic =
    file.type === 'image/heic' ||
    file.type === 'image/heif' ||
    /\.(heic|heif)$/i.test(file.name)

  if (looksLikeHeic) {
    return "HEIC photos aren't supported by most browsers yet. Export it as a JPG or PNG first."
  }

  if (file.size > MAX_FILE_BYTES) {
    return 'That image is over 30 MB. Try a smaller file.'
  }

  if (file.size === 0) {
    return 'That file appears to be empty. Try another image.'
  }

  const typeIsSupported = (ACCEPTED_FILE_TYPES as readonly string[]).includes(file.type)
  const typeIsMissingButNamedLikeAnImage = !file.type && EXTENSION_PATTERN.test(file.name)

  if (!typeIsSupported && !typeIsMissingButNamedLikeAnImage) {
    return "That file type isn't supported. Try a PNG, JPG, WebP, AVIF, GIF or BMP image."
  }

  return null
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB']
  const unitIndex = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1000)))
  const value = bytes / 1000 ** unitIndex
  const digits = unitIndex === 0 ? 0 : value >= 10 ? 1 : 2

  return `${value.toFixed(digits)} ${units[unitIndex]}`
}

export function formatDuration(milliseconds: number): string {
  if (milliseconds < 1000) return `${Math.max(1, Math.round(milliseconds))} ms`
  return `${(milliseconds / 1000).toFixed(milliseconds < 10_000 ? 1 : 0)} s`
}

export function fileBaseName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '').trim()
  return (base || 'image').slice(0, 80)
}

export type LoadedImage = {
  url: string
  width: number
  height: number
}

export async function loadImage(file: File): Promise<LoadedImage> {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.decoding = 'async'
  image.src = url

  try {
    await image.decode()

    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('The image has no readable dimensions.')
    }

    return { url, width: image.naturalWidth, height: image.naturalHeight }
  } catch {
    URL.revokeObjectURL(url)
    throw new Error(
      "That image couldn't be opened. It may be damaged, or in a format this browser can't read.",
    )
  }
}
