import { BlockNoteSchema, defaultBlockSpecs, type PartialBlock } from '@blocknote/core'
import { BlockNoteView } from '@blocknote/mantine'
import '@blocknote/mantine/style.css'
import { useCreateBlockNote } from '@blocknote/react'
import { useEffect, useRef, useState } from 'react'
import { message } from './api'
import { useTheme } from './settings'
import { errorText, quietText } from './ui'

// Without these: they would load files from the internet. Photos go in the build log.
const { audio: _audio, file: _file, image: _image, video: _video, ...blockSpecs } = defaultBlockSpecs
const schema = BlockNoteSchema.create({ blockSpecs })

const SAVE_AFTER_MS = 500

type Props = { initial: object[]; onSave: (notes: object[]) => Promise<unknown> }

/** `initial` is only read once: afterwards the editor holds the text. */
export default function NotesEditor({ initial, onSave }: Props) {
  const theme = useTheme()
  const editor = useCreateBlockNote({
    schema,
    initialContent: initial.length > 0 ? (initial as PartialBlock<typeof schema.blockSchema>[]) : undefined,
  })
  const [state, setState] = useState<'saved' | 'saving' | 'failed'>()
  const [error, setError] = useState('')
  const timer = useRef<number>(undefined)
  const saved = useRef<string>(undefined)
  saved.current ??= JSON.stringify(editor.document)

  async function save() {
    window.clearTimeout(timer.current)
    const text = JSON.stringify(editor.document)
    if (text === saved.current) return
    const before = saved.current
    saved.current = text
    setState('saving')
    try {
      await onSave(JSON.parse(text))
      if (saved.current === text) setState('saved')
    } catch (e) {
      // Forget it was sent, so the next change or a retry sends it again.
      if (saved.current === text) saved.current = before
      setError(message(e))
      setState('failed')
    }
  }

  const latestSave = useRef(save)
  latestSave.current = save
  // Leaving the page or closing the window must not lose the last words.
  useEffect(() => {
    const flush = () => void latestSave.current()
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  return (
    <>
      <div aria-live="polite" className={`h-5 px-1.5 text-xs ${quietText}`}>
        {state === 'saving' && 'Saving…'}
        {state === 'saved' && 'Saved'}
        {state === 'failed' && (
          <span className={errorText}>
            Not saved: {error}{' '}
            <button className="underline" onClick={() => void save()}>
              Try again
            </button>
          </span>
        )}
      </div>
      <BlockNoteView
        editor={editor}
        theme={theme}
        aria-label="Notes"
        className="notes"
        onChange={() => {
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => void latestSave.current(), SAVE_AFTER_MS)
        }}
      />
    </>
  )
}
