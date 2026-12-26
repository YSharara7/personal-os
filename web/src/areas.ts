import type { IconName } from './Icon'

/** The places on the map. A section's page keeps the icon and color of its place. */
export const AREAS = {
  tasks: { title: 'Tasks', icon: 'all', color: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' },
  calendar: {
    title: 'Calendar',
    icon: 'calendar',
    color: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
  },
  projects: {
    title: 'Projects',
    icon: 'projects',
    color: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  },
  classes: {
    title: 'Classes',
    icon: 'classes',
    color: 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300',
  },
  habits: {
    title: 'Habits',
    icon: 'habits',
    color: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  },
  settings: {
    title: 'Settings',
    icon: 'settings',
    color: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-200',
  },
} satisfies Record<string, { title: string; icon: IconName; color: string }>

export type Area = keyof typeof AREAS
