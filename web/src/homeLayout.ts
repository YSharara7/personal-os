import type { Area } from './areas'

export type HomeCard = Area | 'sleep'
/** The cards in the left, middle and right column, from top to bottom. */
export type Layout = HomeCard[][]

export const DEFAULT_LAYOUT: Layout = [['tasks', 'calendar', 'settings'], ['projects'], ['sleep', 'habits', 'classes']]

/** A layout saved before a card existed gets that card at the bottom of its usual column. */
export function complete(saved: Layout | null): Layout {
  if (!saved) return DEFAULT_LAYOUT
  return saved.map((column, index) => [
    ...column,
    ...DEFAULT_LAYOUT[index]!.filter((card) => !saved.some((cards) => cards.includes(card))),
  ])
}

/** Moves a card to a place, counted without the card itself. */
export function moveCard(layout: Layout, card: HomeCard, column: number, index: number): Layout {
  const rest = layout.map((cards) => cards.filter((other) => other !== card))
  rest[column]!.splice(index, 0, card)
  return rest
}
