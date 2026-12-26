import { AREAS, type Area } from './areas'
import { Icon } from './Icon'
import { quietText } from './ui'

/** The icon of a section. It moves between its place on the map and its page. */
export function AreaBadge({ area }: { area: Area }) {
  return (
    <span
      style={{ viewTransitionName: `badge-${area}` }}
      className={`shrink-0 rounded-lg p-2 transition-transform group-hover:scale-110 ${AREAS[area].color}`}
    >
      <Icon name={AREAS[area].icon} />
    </span>
  )
}

export function PageHeader({ area, title, subtitle }: { area: Area; title: string; subtitle?: string }) {
  return (
    <header className="flex items-center gap-3">
      <AreaBadge area={area} />
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight break-words">{title}</h1>
        {subtitle && <p className={`text-sm ${quietText}`}>{subtitle}</p>}
      </div>
    </header>
  )
}
