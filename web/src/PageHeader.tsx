export function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="rounded-2xl bg-linear-to-r from-teal-700 via-cyan-700 to-sky-700 px-6 py-5 text-white shadow-md">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-teal-50">{subtitle}</p>
    </header>
  )
}
