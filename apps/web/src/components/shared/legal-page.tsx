import type { ReactNode } from "react";

/** Simple, readable layout for the Privacy and Terms pages. */
export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: ReactNode; sections: { heading: string; body: ReactNode }[] }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <div className="text-xs font-semibold tracking-wider text-primary uppercase">CareShelf</div>
      <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p>
      <div className="mt-6 rounded-2xl border bg-card/60 p-5 text-muted-foreground">{intro}</div>
      <div className="mt-8 space-y-8">
        {sections.map((s, i) => (
          <section key={s.heading}>
            <h2 className="text-lg font-semibold">{i + 1}. {s.heading}</h2>
            <div className="mt-2 space-y-2 leading-relaxed text-muted-foreground [&_li]:ml-5 [&_li]:list-disc">{s.body}</div>
          </section>
        ))}
      </div>
    </article>
  );
}
