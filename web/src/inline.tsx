import type { KeyboardEvent } from 'react'

type TextProps = {
  label: string
  value: string
  placeholder?: string
  required?: boolean
  maxLength: number
  className?: string
  onSave: (value: string) => void
}

/** Text that is edited where it stands, and saved when the user leaves it or presses Enter. */
export function InlineText({ label, value, placeholder, required, maxLength, className = '', onSave }: TextProps) {
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') event.currentTarget.value = value
    if (event.key === 'Escape' || event.key === 'Enter') {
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
        const text = event.target.value.replace(/\s+/g, ' ').trim()
        if (required && !text) event.target.value = value
        else if (text !== value) onSave(text)
      }}
      className={`field-sizing-content min-w-0 resize-none rounded-md bg-transparent px-1.5 -outline-offset-1 transition-colors placeholder:text-neutral-500 hover:bg-neutral-100 dark:placeholder:text-neutral-400 dark:hover:bg-neutral-800 ${className}`}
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
      className={`rounded-md bg-transparent px-1.5 py-0.5 text-sm transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800 ${className}`}
    />
  )
}
