export function Scene({ name, title, quiet = false, children }: { name: string; title: string; quiet?: boolean; children: React.ReactNode }) {
  return <section ref={(node) => { if (node && !quiet && !node.contains(document.activeElement)) node.focus({ preventScroll: true }) }} className={`journey ${name}`} aria-label={quiet ? undefined : title} aria-hidden={quiet || undefined} tabIndex={quiet ? undefined : -1}>
    {quiet ? null : <h1 className="sr-only">{title}</h1>}{children}
  </section>
}
