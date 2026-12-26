const PATHS = {
  home: 'M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6',
  all: 'M4 13h4l2 3h4l2-3h4M4 13l3-8h10l3 8v6H4z',
  today:
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  upcoming: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  overdue: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  completed: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12l3 3 5-6',
  backups: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4',
  projects: 'M3 6h6l2 2h10v11H3z',
  classes: 'M12 5L2 10l10 5 10-5zM6 12v5c3 3 9 3 12 0v-5M22 10v6',
  calendar: 'M4 5h16v15H4zM4 10h16M4 15h16M9.300 10v10M14.700 10v10M8 3v4M16 3v4',
  habits: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  flame: 'M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0C7 11 8.500 10 9 8c1.500 1 2 2 2 3 1.500-2 1.800-5 1-8z',
  tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
  subtasks: 'M4 6l1.5 1.5L8 5M12 6h8M4 17l1.5 1.5L8 16M12 17h8',
  open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  add: 'M12 5v14M5 12h14',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  sleep: 'M20 14A8 8 0 1 1 10 4a6.500 6.500 0 0 0 10 10z',
  settings: 'M4 7h9M17 7h3M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M4 17h3M11 17h9M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  connections: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  flag: 'M6 21V4h12l-3 4 3 4H6',
}
export type IconName = keyof typeof PATHS

/** Decorative: the control around it must have a label. */
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
