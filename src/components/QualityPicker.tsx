import { approximateMegabytes, QUALITIES } from '../lib/qualities'
import type { Quality, QualityId } from '../lib/qualities'
import { formatBytes } from '../lib/files'

type QualityPickerProps = {
  value: Quality
  onChange: (id: QualityId) => void
}

export function QualityPicker({ value, onChange }: QualityPickerProps) {
  return (
    <div className="quality-picker" role="radiogroup" aria-labelledby="quality-label">
      <div className="quality-picker__head">
        <span className="quality-picker__label" id="quality-label">
          Model
        </span>
        <span className="quality-picker__meta">Same cutout &middot; uncompressed model is 2&times; the size</span>
      </div>

      <div className="quality-picker__options">
        {QUALITIES.map((option) => (
          <label
            key={option.id}
            className={`quality-option${option.id === value.id ? ' is-active' : ''}`}
          >
            <input
              className="visually-hidden"
              type="radio"
              name="model-quality"
              value={option.id}
              checked={option.id === value.id}
              onChange={() => onChange(option.id)}
            />
            <span className="quality-option__name">{option.label}</span>
            <span className="quality-option__size">
              &asymp;{approximateMegabytes(option.downloadBytes)}
            </span>
          </label>
        ))}
      </div>

      <p className="quality-picker__note" aria-live="polite">
        <b>{value.label}</b> &middot; {value.note} {formatBytes(value.downloadBytes)} first-run
        download, cached by your browser.
      </p>
    </div>
  )
}
