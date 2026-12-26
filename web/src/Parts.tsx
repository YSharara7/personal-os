import type { SubmitEvent } from 'react'
import { api } from './api'
import { Icon } from './Icon'
import { InlineText, StatusSelect } from './inline'
import type { Part } from './projectTypes'
import { field, quietButton, quietText } from './ui'

const STATUSES = {
  needed: { label: 'Needed', color: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200' },
  ordered: { label: 'Ordered', color: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  here: { label: 'Here', color: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200' },
}

const formatMoney = (cents: number, currency = 'USD') =>
  (cents / 100).toLocaleString(undefined, { style: 'currency', currency })

const cost = (parts: Part[]) => parts.reduce((sum, part) => sum + part.quantity * (part.unit_price_cents ?? 0), 0)

type Props = {
  projectId: string
  parts: Part[]
  run: (action: () => Promise<unknown>) => Promise<boolean>
  onChange: (change: (current: Part[]) => Part[]) => void
}

const cell = 'border-b border-neutral-200 py-1 pr-2 dark:border-neutral-700'
const numberInput =
  'rounded-md bg-transparent px-1.5 py-1 text-right tabular-nums transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/60'

export function Parts({ projectId, parts, run, onChange }: Props) {
  function update(part: Part, fields: Partial<Part>) {
    return run(async () => {
      const saved = await api<Part>('PATCH', `/parts/${part.id}`, fields)
      onChange((current) => current.map((p) => (p.id === saved.id ? saved : p)))
    })
  }

  async function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const name = new FormData(form).get('name')
    const added = await run(async () => {
      const part = await api<Part>('POST', `/projects/${projectId}/parts`, { name })
      onChange((current) => [...current, part])
    })
    if (added) form.reset()
  }

  const toBuy = parts.filter((part) => part.status === 'needed')
  const unpriced = parts.filter((part) => part.unit_price_cents === null).length

  return (
    <>
      {parts.length > 0 && (
        <div className="relative overflow-x-auto px-1.5">
          <table className="w-full min-w-150 text-sm">
            <thead className={`text-left text-xs ${quietText}`}>
              <tr>
                <th className={`${cell} pl-1.5 font-medium`}>Part</th>
                <th className={`${cell} w-28 font-medium`}>Status</th>
                <th className={`${cell} w-20 text-right font-medium`}>Quantity</th>
                <th className={`${cell} w-24 text-right font-medium`}>Price each</th>
                <th className={`${cell} w-24 text-right font-medium`}>Total</th>
                <th className={`${cell} w-40 font-medium`}>Link</th>
                <th className={`${cell} w-8`}>
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part) => (
                <tr key={part.id} className="group animate-rise">
                  <td className={cell}>
                    <InlineText
                      label={`Part ${part.name}`}
                      value={part.name}
                      required
                      maxLength={200}
                      onSave={(name) => void update(part, { name })}
                      className="block w-full py-1"
                    />
                  </td>
                  <td className={cell}>
                    <StatusSelect
                      label={`Status of ${part.name}`}
                      value={part.status}
                      options={STATUSES}
                      onChange={(status) => void update(part, { status })}
                    />
                  </td>
                  <td className={`${cell} text-right`}>
                    <input
                      key={part.quantity}
                      type="number"
                      min={1}
                      max={100000}
                      required
                      aria-label={`Quantity of ${part.name}`}
                      defaultValue={part.quantity}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      onBlur={(e) => {
                        const quantity = e.target.valueAsNumber
                        if (!e.target.checkValidity()) e.target.value = String(part.quantity)
                        else if (quantity !== part.quantity) void update(part, { quantity })
                      }}
                      className={`w-16 ${numberInput}`}
                    />
                  </td>
                  <td className={`${cell} text-right`}>
                    <input
                      key={part.unit_price_cents}
                      type="number"
                      min={0}
                      max={1000000}
                      step="0.01"
                      placeholder="0.00"
                      aria-label={`Price of one ${part.name}`}
                      defaultValue={part.unit_price_cents === null ? '' : (part.unit_price_cents / 100).toFixed(2)}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      onBlur={(e) => {
                        const cents = e.target.value === '' ? null : Math.round(e.target.valueAsNumber * 100)
                        if (!e.target.checkValidity()) {
                          e.target.value =
                            part.unit_price_cents === null ? '' : (part.unit_price_cents / 100).toFixed(2)
                        } else if (cents !== part.unit_price_cents) void update(part, { unit_price_cents: cents })
                      }}
                      className={`w-22 ${numberInput}`}
                    />
                  </td>
                  <td className={`${cell} text-right tabular-nums`}>
                    {part.unit_price_cents !== null && formatMoney(cost([part]), part.currency)}
                  </td>
                  <td className={cell}>
                    <span className="flex items-center gap-1">
                      <input
                        key={part.link}
                        aria-label={`Link for ${part.name}`}
                        placeholder="Paste a link"
                        maxLength={2000}
                        defaultValue={part.link}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        onBlur={(e) => {
                          const text = e.target.value.trim()
                          const link = text && !/^https?:\/\//i.test(text) ? `https://${text}` : text
                          if (link !== part.link) void update(part, { link })
                        }}
                        className={`min-w-0 flex-1 truncate rounded-md bg-transparent px-1.5 py-1 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/60 ${quietText}`}
                      />
                      {part.link && (
                        <a
                          href={part.link}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open the link for ${part.name}`}
                          title="Open in your browser"
                          className="rounded-md p-1 text-blue-700 hover:bg-neutral-200 dark:text-blue-400 dark:hover:bg-neutral-700"
                        >
                          <Icon name="open" className="size-4" />
                        </a>
                      )}
                    </span>
                  </td>
                  <td className="border-b border-neutral-200 dark:border-neutral-700">
                    <button
                      aria-label={`Delete part ${part.name}`}
                      title="Delete"
                      onClick={() =>
                        void run(async () => {
                          await api('DELETE', `/parts/${part.id}`)
                          onChange((current) => current.filter((p) => p.id !== part.id))
                        })
                      }
                      className="rounded-md p-1.5 text-neutral-500 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-neutral-200 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-red-400"
                    >
                      <Icon name="delete" className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="flex flex-wrap justify-end gap-x-4 py-2 pr-2 text-sm">
            {unpriced > 0 && <span className={quietText}>{unpriced} without a price</span>}
            <span className={quietText}>Still to buy {formatMoney(cost(toBuy))}</span>
            <strong>Total {formatMoney(cost(parts))}</strong>
          </p>
        </div>
      )}
      <form onSubmit={add} className="mt-1 flex gap-2 px-1.5">
        <input
          name="name"
          aria-label="New part"
          placeholder="Add a part, such as Brushless motor"
          required
          pattern=".*\S.*"
          title="Enter a name"
          maxLength={200}
          className={`min-w-0 flex-1 ${field}`}
        />
        <button className={quietButton}>Add</button>
      </form>
    </>
  )
}
