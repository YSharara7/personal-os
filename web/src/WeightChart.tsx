import { useState } from 'react'
import { formatDate } from './dates'
import { axisTicks, pounds, type Weight, type WeightGoal } from './healthData'

const WIDTH = 720
const HEIGHT = 220
const LEFT = 36
const RIGHT = 16
const TOP = 12
const BOTTOM = 26

const time = (day: string) => new Date(`${day}T00:00`).getTime()

/** Weight over time, with the goal as a dashed line. The table below it lists the same numbers. */
export function WeightChart({ weights, goal }: { weights: Weight[]; goal: WeightGoal | null }) {
  const [hovered, setHovered] = useState<number>()
  const first = weights[0]!
  const last = weights.at(-1)!
  const values = weights.map((weight) => weight.pounds)
  if (goal) values.push(goal.pounds)
  const ticks = axisTicks(Math.min(...values), Math.max(...values))
  const [low, high] = [ticks[0]!, ticks.at(-1)!]
  const span = time(last.measured_on) - time(first.measured_on)

  const x = (day: string) =>
    span === 0
      ? (LEFT + WIDTH - RIGHT) / 2
      : LEFT + ((time(day) - time(first.measured_on)) / span) * (WIDTH - LEFT - RIGHT)
  const y = (value: number) => TOP + ((high - value) / (high - low)) * (HEIGHT - TOP - BOTTOM)
  const point = hovered === undefined ? undefined : weights[hovered]
  const text = 'fill-neutral-600 text-[11px] tabular-nums dark:fill-neutral-400'

  return (
    <div className="relative">
      <svg
        role="img"
        aria-label={`Weight from ${pounds(first.pounds)} on ${formatDate(first.measured_on)} to ${pounds(last.pounds)} on ${formatDate(last.measured_on)}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        onPointerLeave={() => setHovered(undefined)}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const at = ((event.clientX - box.left) / box.width) * WIDTH
          const distances = weights.map((weight) => Math.abs(x(weight.measured_on) - at))
          setHovered(distances.indexOf(Math.min(...distances)))
        }}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-neutral-200 dark:stroke-neutral-700"
            />
            <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end" className={text}>
              {tick}
            </text>
          </g>
        ))}
        {goal && (
          <>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y(goal.pounds)}
              y2={y(goal.pounds)}
              strokeWidth="1.5"
              strokeDasharray="5 4"
              className="stroke-neutral-500 dark:stroke-neutral-400"
            />
            <text x={LEFT + 4} y={y(goal.pounds) - 5} className={text}>
              Goal {pounds(goal.pounds)}
            </text>
          </>
        )}
        <text x={x(first.measured_on)} y={HEIGHT - 6} textAnchor={span ? 'start' : 'middle'} className={text}>
          {formatDate(first.measured_on)}
        </text>
        {span > 0 && (
          <text x={WIDTH - RIGHT} y={HEIGHT - 6} textAnchor="end" className={text}>
            {formatDate(last.measured_on)}
          </text>
        )}
        {point && (
          <line
            x1={x(point.measured_on)}
            x2={x(point.measured_on)}
            y1={TOP}
            y2={HEIGHT - BOTTOM}
            className="stroke-neutral-400 dark:stroke-neutral-500"
          />
        )}
        <polyline
          points={weights.map((weight) => `${x(weight.measured_on)},${y(weight.pounds)}`).join(' ')}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-teal-700 dark:stroke-teal-400"
        />
        {[last, ...(point && point !== last ? [point] : [])].map((weight) => (
          <circle
            key={weight.measured_on}
            cx={x(weight.measured_on)}
            cy={y(weight.pounds)}
            r="4.5"
            strokeWidth="2"
            className="fill-teal-700 stroke-white dark:fill-teal-400 dark:stroke-neutral-800"
          />
        ))}
      </svg>
      {point && (
        <p
          aria-hidden
          style={{ left: `${Math.min(90, Math.max(10, (x(point.measured_on) / WIDTH) * 100))}%` }}
          className="pointer-events-none absolute -top-2 -translate-x-1/2 rounded-md bg-neutral-900 px-2 py-1 text-xs whitespace-nowrap text-white dark:bg-neutral-100 dark:text-neutral-900"
        >
          <span className="font-semibold">{pounds(point.pounds)}</span> {formatDate(point.measured_on)}
        </p>
      )}
    </div>
  )
}
