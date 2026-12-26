import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { api, message } from './api'
import { formatDate, isoDate } from './dates'
import { Icon } from './Icon'
import { InlineDate, InlineText } from './inline'
import { preparePhoto } from './photos'
import type { LogEntry } from './projectTypes'
import { card, errorText, field, primaryButton, quietButton, quietText } from './ui'

function Photo({ id, label, onOpen }: { id: string; label: string; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)

  // An <img> can't send the launch token, so the image is fetched here.
  useEffect(() => {
    let objectUrl: string | undefined
    let stale = false
    api<Blob>('GET', `/photos/${id}`).then(
      (blob) => {
        if (stale) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      },
      () => setFailed(true),
    )
    return () => {
      stale = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])

  return (
    <button
      aria-label={`Open ${label}`}
      disabled={!url}
      onClick={() => url && onOpen(url)}
      className="h-32 min-w-24 cursor-pointer overflow-hidden rounded-md bg-neutral-100 text-xs transition hover:brightness-90 dark:bg-neutral-800"
    >
      {url && <img src={url} alt={label} className="h-full animate-rise object-cover" />}
      {failed && <span className={quietText}>Can't load</span>}
    </button>
  )
}

type Props = {
  projectId: string
  entries: LogEntry[]
  run: (action: () => Promise<unknown>) => Promise<boolean>
  onChange: (change: (current: LogEntry[]) => LogEntry[]) => void
}

/** Newest day first, like the API. */
const inOrder = (entries: LogEntry[]) => entries.toSorted((a, b) => b.happened_on.localeCompare(a.happened_on))

export function BuildLog({ projectId, entries, run, onChange }: Props) {
  const [busy, setBusy] = useState(false)
  const [chosen, setChosen] = useState(0)
  const [photoErrors, setPhotoErrors] = useState<string[]>([])
  const [deleting, setDeleting] = useState<string>()
  const [opened, setOpened] = useState<{ entry: LogEntry; photo: string; url: string }>()
  const viewer = useRef<HTMLDialogElement>(null)

  const replace = (saved: LogEntry) =>
    onChange((current) => inOrder(current.map((entry) => (entry.id === saved.id ? saved : entry))))

  /** One bad photo must not lose the others, or the text. */
  async function upload(entryId: string, files: File[]) {
    const problems: string[] = []
    for (const file of files) {
      try {
        replace(await api<LogEntry>('POST', `/log-entries/${entryId}/photos`, await preparePhoto(file)))
      } catch (e) {
        problems.push(message(e))
      }
    }
    setPhotoErrors(problems)
  }

  async function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const files = (data.getAll('photos') as File[]).filter((file) => file.size > 0)
    setBusy(true)
    let entry: LogEntry | undefined
    const added = await run(async () => {
      const fields = { text: data.get('text'), happened_on: data.get('happened_on') }
      entry = await api<LogEntry>('POST', `/projects/${projectId}/log-entries`, fields)
      onChange((current) => inOrder([entry!, ...current]))
    })
    if (added) {
      form.reset()
      setChosen(0)
      await upload(entry!.id, files)
    }
    setBusy(false)
  }

  const update = (entry: LogEntry, fields: Partial<LogEntry>) =>
    void run(async () => replace(await api<LogEntry>('PATCH', `/log-entries/${entry.id}`, fields)))

  function deletePhoto() {
    const { entry, photo } = opened!
    viewer.current?.close()
    void run(async () => {
      await api('DELETE', `/photos/${photo}`)
      onChange((current) =>
        current.map((e) => (e.id === entry.id ? { ...e, photos: e.photos.filter((id) => id !== photo) } : e)),
      )
    })
  }

  return (
    <div className="px-1.5">
      <form onSubmit={add} className={`p-3 focus-within:border-blue-500 dark:focus-within:border-blue-500 ${card}`}>
        <textarea
          name="text"
          aria-label="New log entry"
          placeholder="What did you do, what broke, what fixed it?"
          required
          maxLength={20000}
          rows={2}
          className="field-sizing-content min-h-14 w-full resize-none bg-transparent px-1 text-sm outline-none placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            name="happened_on"
            type="date"
            aria-label="Date of the entry"
            required
            max="9999-12-31"
            defaultValue={isoDate(new Date())}
            className={field}
          />
          <label
            className={`cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-blue-500 ${quietButton}`}
          >
            {chosen === 0 ? 'Add photos' : chosen === 1 ? '1 photo chosen' : `${chosen} photos chosen`}
            <input
              name="photos"
              type="file"
              aria-label="Photos"
              accept="image/*"
              multiple
              onChange={(e) => setChosen(e.target.files?.length ?? 0)}
              className="sr-only"
            />
          </label>
          <button disabled={busy} className={`ml-auto ${primaryButton}`}>
            {busy ? 'Saving…' : 'Add to log'}
          </button>
        </div>
      </form>

      {photoErrors.length > 0 && (
        <div role="alert" className={`mt-3 ${errorText}`}>
          <p>The text is saved, but some photos were not added:</p>
          <ul className="list-disc pl-5">
            {photoErrors.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      <ol className="mt-5 border-l-2 border-neutral-200 dark:border-neutral-700">
        {entries.map((entry) => (
          <li key={entry.id} className="group relative animate-rise pb-6 pl-5">
            <span aria-hidden className="absolute top-2 -left-[7px] size-3 rounded-full bg-blue-600" />
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">{formatDate(entry.happened_on)}</h3>
              <span className="flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                <InlineDate
                  label="Change the date"
                  value={entry.happened_on}
                  onSave={(happened_on) => happened_on && update(entry, { happened_on })}
                  className={quietText}
                />
                <label
                  className={`cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-blue-500 ${quietButton}`}
                >
                  Add photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      const files = [...(e.target.files ?? [])]
                      e.target.value = ''
                      void upload(entry.id, files)
                    }}
                  />
                </label>
                <button onClick={() => setDeleting(entry.id)} className={quietButton}>
                  Delete
                </button>
              </span>
            </div>
            {deleting === entry.id && (
              <p className="flex animate-rise flex-wrap items-center gap-2 text-sm">
                Delete this entry and its photos?
                <button
                  autoFocus
                  onClick={() =>
                    void run(async () => {
                      await api('DELETE', `/log-entries/${entry.id}`)
                      onChange((current) => current.filter((e) => e.id !== entry.id))
                    })
                  }
                  className={`${quietButton} font-medium text-red-700 dark:text-red-400`}
                >
                  Delete entry
                </button>
                <button onClick={() => setDeleting(undefined)} className={quietButton}>
                  Cancel
                </button>
              </p>
            )}
            <InlineText
              label="Log entry"
              value={entry.text}
              required
              multiline
              maxLength={20000}
              onSave={(text) => update(entry, { text })}
              className="-ml-1.5 block w-full py-1 text-sm"
            />
            {entry.photos.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {entry.photos.map((photo, index) => (
                  <Photo
                    key={photo}
                    id={photo}
                    label={`photo ${index + 1} from ${formatDate(entry.happened_on)}`}
                    onOpen={(url) => {
                      setOpened({ entry, photo, url })
                      viewer.current?.showModal()
                    }}
                  />
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      {entries.length === 0 && <p className={`pl-5 text-sm ${quietText}`}>Nothing logged yet.</p>}

      <dialog
        ref={viewer}
        aria-label="Photo"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        onClose={() => setOpened(undefined)}
        className="m-auto animate-rise rounded-lg bg-white p-3 text-neutral-900 backdrop:bg-black/70 dark:bg-neutral-800 dark:text-neutral-100"
      >
        {opened && (
          <>
            <img src={opened.url} alt="" className="max-h-[80vh] max-w-[85vw] rounded" />
            <div className="mt-2 flex justify-between">
              <button onClick={deletePhoto} className={`${quietButton} text-red-700 dark:text-red-400`}>
                <Icon name="delete" className="mr-1 inline size-4" />
                Delete photo
              </button>
              <button autoFocus onClick={() => viewer.current?.close()} className={quietButton}>
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  )
}
