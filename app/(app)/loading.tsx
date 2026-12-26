export default function AppLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">Loading page…</span>
      <div aria-hidden="true" className="animate-pulse space-y-5">
        <div className="space-y-3 pb-2">
          <div className="h-2.5 w-28 rounded-full bg-elevated/80" />
          <div className="h-8 w-72 max-w-full rounded-xl bg-elevated/70" />
          <div className="h-3.5 w-full max-w-2xl rounded-full bg-elevated/50" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-28 rounded-2xl border border-border bg-card/50" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="h-72 rounded-2xl border border-border bg-card/50 lg:col-span-7" />
          <div className="h-72 rounded-2xl border border-border bg-card/50 lg:col-span-5" />
        </div>
      </div>
    </div>
  )
}
