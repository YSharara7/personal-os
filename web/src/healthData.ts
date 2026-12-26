export type Weight = { measured_on: string; pounds: number }
export type WeightGoal = { pounds: number; reach_by: string | null }
export type Exercise = { name: string; sets: number; reps: number; pounds: number | null }
export type Workout = { id: string; name: string; done_on: string; minutes: number | null; exercises: Exercise[] }

export const pounds = (value: number) => `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} lb`

/** How far the goal is, or 'Goal reached'. The first weight tells whether the goal is to lose or to gain. */
export function goalText(weights: Weight[], goal: WeightGoal) {
  const first = weights[0]
  const latest = weights.at(-1)
  if (!first || !latest) return ''
  const left = first.pounds > goal.pounds ? latest.pounds - goal.pounds : goal.pounds - latest.pounds
  return left < 0.05 ? 'Goal reached' : `${pounds(left)} to go`
}

/** Round numbers from just below `low` to just above `high`, about four steps apart. */
export function axisTicks(low: number, high: number) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((size) => (high - low) / size <= 4) ?? 500
  const from = Math.floor(low / step)
  const to = Math.max(Math.ceil(high / step), from + 1)
  return Array.from({ length: to - from + 1 }, (_, index) => (from + index) * step)
}
