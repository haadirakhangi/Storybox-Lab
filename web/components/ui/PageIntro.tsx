/** The header of a lab page: notebook reference, title, lead and "after this page you can explain". */
export function PageIntro({
  kicker,
  title,
  lead,
  goals,
  note,
}: {
  kicker: string;
  title: string;
  lead: React.ReactNode;
  goals: React.ReactNode[];
  note?: React.ReactNode;
}) {
  return (
    <div className="hide-in-lecture mb-10">
      <div className="mb-3 text-[13px] font-medium uppercase tracking-wider text-ink-3">{kicker}</div>
      <h1 className="mb-3 text-[2.5rem] font-bold leading-[1.1] tracking-tight text-ink">{title}</h1>
      <p className="max-w-[62ch] text-[1.2rem] leading-relaxed text-ink-2">{lead}</p>
      <div className="mt-6 rounded-xl border border-line bg-surface px-5 py-4 text-[15.5px]">
        <div className="mb-1.5 font-semibold text-ink">After this page you can explain</div>
        <ul className="list-disc space-y-1 pl-5 text-ink-2">
          {goals.map((g, i) => (
            <li key={i}>{g}</li>
          ))}
        </ul>
        {note && <p className="mt-3 text-[14px] text-ink-3">{note}</p>}
      </div>
    </div>
  );
}

export function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded border border-line bg-surface-2 px-1 font-mono text-[0.88em]">{children}</code>;
}
