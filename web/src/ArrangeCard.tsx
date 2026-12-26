import type { ReactNode } from 'react'
import { AREAS } from './areas'
import { moveCard, type HomeCard, type Layout } from './homeLayout'

const titleOf = (name: HomeCard) => (name === 'sleep' ? 'Sleep' : AREAS[name].title)

type Props = {
  name: HomeCard
  arranging: boolean
  layout: Layout
  onMove: (layout: Layout, moved: string) => void
  children: ReactNode
}

/** A place on the home page. While arranging it can be dragged, or moved with buttons, and the card itself rests. */
export function ArrangeCard({ name, arranging, layout, onMove, children }: Props) {
  const column = layout.findIndex((cards) => cards.includes(name))
  const index = layout[column]!.indexOf(name)
  const title = titleOf(name)

  const moves = [
    ['left', '←', column > 0, column - 1, index],
    ['up', '↑', index > 0, column, index - 1],
    ['down', '↓', index < layout[column]!.length - 1, column, index + 1],
    ['right', '→', column < 2, column + 1, index],
  ] as const

  return (
    <div
      className={`place relative ${arranging ? 'cursor-grab rounded-lg outline-2 outline-offset-2 outline-blue-500 outline-dashed' : ''}`}
      draggable={arranging}
      onDragStart={(event) => event.dataTransfer.setData('text/plain', name)}
      onDragOver={(event) => arranging && event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        const dragged = layout.flat().find((card) => card === event.dataTransfer.getData('text/plain'))
        if (dragged && dragged !== name) onMove(moveCard(layout, dragged, column, index), `${titleOf(dragged)} moved`)
      }}
    >
      {/* The path from the place above, whichever that is. */}
      {(index > 0 || column === 1) && (
        <span
          aria-hidden
          className="absolute -top-6 left-1/2 hidden h-6 w-0.5 bg-[repeating-linear-gradient(currentColor_0_4px,transparent_4px_10px)] text-neutral-300 lg:block dark:text-neutral-700"
        />
      )}
      <div inert={arranging}>{children}</div>
      {arranging && (
        <div
          role="group"
          aria-label={`Move ${title}`}
          className="absolute top-4 right-4 z-10 flex gap-1 rounded-md bg-white p-1 dark:bg-neutral-800"
        >
          {moves.map(([way, arrow, possible, toColumn, toIndex]) => (
            <button
              key={way}
              id={`move-${name}-${way}`}
              aria-label={`Move ${title} ${way}`}
              aria-disabled={!possible}
              onClick={() => possible && onMove(moveCard(layout, name, toColumn, toIndex), `${title} moved ${way}`)}
              className="size-8 cursor-pointer rounded-md border border-neutral-300 bg-white text-sm shadow-sm transition hover:bg-neutral-100 active:scale-95 aria-disabled:cursor-default aria-disabled:text-neutral-400 aria-disabled:shadow-none dark:aria-disabled:text-neutral-500 dark:border-neutral-600 dark:bg-neutral-700 dark:hover:bg-neutral-600"
            >
              {arrow}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
