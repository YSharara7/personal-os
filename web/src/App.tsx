import { Tasks } from './Tasks'

export function App() {
  return (
    <div className="flex min-h-screen bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <aside className="w-52 shrink-0 border-r border-zinc-200 p-4 dark:border-zinc-800">
        <p className="px-2 font-semibold tracking-tight">PersonalOS</p>
        <nav className="mt-6 text-sm">
          <a
            aria-current="page"
            className="block rounded-md bg-zinc-100 px-2 py-1.5 font-medium dark:bg-zinc-800"
          >
            Tasks
          </a>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-10 py-8">
        <Tasks />
      </main>
    </div>
  )
}
