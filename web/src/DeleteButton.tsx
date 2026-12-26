import { useState } from 'react'
import { quietButton } from './ui'

/** Asks once more, in place, before it deletes. */
export function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <button
      // A new button, so that it takes the focus.
      key={String(asking)}
      type="button"
      autoFocus={asking}
      onClick={(event) => {
        if (!asking) setAsking(true)
        // The second half of a double click on "Delete…" lands here, and must not delete.
        else if (event.detail < 2) onDelete()
      }}
      className={`${quietButton} ml-auto text-red-700 dark:text-red-400`}
    >
      {asking ? label : 'Delete…'}
    </button>
  )
}
