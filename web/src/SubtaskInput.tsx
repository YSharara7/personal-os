import type { SubmitEvent } from 'react'
import { field, primaryButton, quietButton } from './ui'

type Props = {
  label: string
  submitLabel: string
  initial?: string
  busy: boolean
  /** False when saving failed; the input then keeps what was typed. */
  onSave: (title: string) => Promise<boolean>
  onCancel: () => void
}

export function SubtaskInput({ label, submitLabel, initial, busy, onSave, onCancel }: Props) {
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (await onSave(String(new FormData(form).get('title')))) form.reset()
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      className="flex animate-rise flex-wrap gap-1 py-1.5"
    >
      <input
        name="title"
        aria-label={label}
        placeholder="Next step"
        autoFocus
        required
        pattern=".*\S.*"
        title="Enter a title"
        maxLength={500}
        defaultValue={initial}
        className={`min-w-40 flex-1 ${field}`}
      />
      <button type="button" onClick={onCancel} className={quietButton}>
        Close
      </button>
      <button disabled={busy} className={primaryButton}>
        {submitLabel}
      </button>
    </form>
  )
}
