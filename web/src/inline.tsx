import type { KeyboardEvent } from 'react'
import { WEEKDAYS } from './dates'

type TextProps = {
  label: string
  value: string
  placeholder?: string
  required?: boolean
  /** Enter starts a new line instead of saving. */
  multiline?: boolean
  maxLength: number
  className?: string
  onSave: (value: string) => void
}

/** Text that is edited where it stands, and saved when the user leaves it or presses Enter. */
export function InlineText({
  label,
  value,
  placeholder,
  required,
  multiline,
  maxLength,
  className = '',
  onSave,
}: TextProps) {
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') event.currentTarget.value = value
    if (event.key === 'Escape' || (event.key === 'Enter' && !multiline)) {
      event.preventDefault()
      event.currentTarget.blur()
    }
  }

  return (
    <textarea
      key={value}
      rows={1}
      aria-label={label}
      defaultValue={value}
      placeholder={placeholder}
      maxLength={maxLength}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        const text = (multiline ? event.target.value : event.target.value.replace(/\s+/g, ' ')).trim()
        if (required && !text) event.target.value = value
        else if (text !== value) onSave(text)
      }}
      className={`field-sizing-content min-w-0 resize-none rounded-md bg-transparent px-1.5 -outline-offset-1 transition-colors placeholder:text-neutral-500 hover:bg-neutral-100 dark:placeholder:text-neutral-400 dark:hover:bg-neutral-700/60 ${className}`}
    />
  )
}

type DateProps = { label: string; value: string | null; className?: string; onSave: (value: string | null) => void }

export function InlineDate({ label, value, className = '', onSave }: DateProps) {
  return (
    <input
      type="date"
      aria-label={label}
      max="9999-12-31"
      defaultValue={value ?? ''}
      onChange={(event) => {
        // While a year is being typed the value passes through years like 0002.
        const date = event.target.value
        if (date === '' || date >= '2000') onSave(date || null)
      }}
      className={`rounded-md bg-transparent px-1.5 py-0.5 text-sm transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/60 ${className}`}
    />
  )
}

type StatusProps<T extends string> = {
  label: string
  value: T
  options: Record<T, { label: string; color: string }>
  onChange: (value: T) => void
}

export function StatusSelect<T extends string>({ label, value, options, onChange }: StatusProps<T>) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`cursor-pointer rounded px-1.5 py-0.5 text-sm font-medium ${options[value].color}`}
    >
      {(Object.keys(options) as T[]).map((key) => (
        <option key={key} value={key} className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-white">
          {options[key].label}
        </option>
      ))}
    </select>
  )
}

type DaysProps = {
  days: number[]
  /** Keeps at least one day on. */
  required?: boolean
  onChange: (days: number[]) => void
}

export function DayButtons({ days, required, onChange }: DaysProps) {
  return WEEKDAYS.map((name, day) => {
    const on = days.includes(day)
    return (
      <button
        key={name}
        aria-pressed={on}
        aria-label={name}
        disabled={required && on && days.length === 1}
        onClick={() => onChange(on ? days.filter((d) => d !== day) : [...days, day])}
        className="cursor-pointer rounded-md border border-neutral-300 px-2 py-0.5 text-xs transition-colors aria-pressed:border-blue-600 aria-pressed:bg-blue-100 aria-pressed:text-blue-800 dark:border-neutral-600 dark:aria-pressed:bg-blue-950 dark:aria-pressed:text-blue-200"
      >
        {name.slice(0, 3)}
      </button>
    )
  })
}
