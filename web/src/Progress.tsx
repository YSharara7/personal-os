import type { ProjectSummary } from './projectTypes'
import { quietText } from './ui'

export function Progress({ project }: { project: ProjectSummary }) {
  const total = project.open_tasks + project.done_tasks
  if (total === 0) return <span className={`text-xs ${quietText}`}>No tasks yet</span>
  return (
    <span className="flex items-center gap-2">
      <progress
        aria-label="Tasks done"
        value={project.done_tasks}
        max={total}
        className="h-1.5 min-w-0 flex-1 appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-neutral-200 dark:[&::-webkit-progress-bar]:bg-neutral-700 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-blue-600 [&::-webkit-progress-value]:transition-[width] [&::-webkit-progress-value]:duration-500"
      />
      <span className={`text-xs whitespace-nowrap tabular-nums ${quietText}`}>
        {project.done_tasks} of {total}
      </span>
    </span>
  )
}
