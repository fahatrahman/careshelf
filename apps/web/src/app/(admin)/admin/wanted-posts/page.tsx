"use client";
import Link from "next/link";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ago, areaLabel } from "@/lib/format";
import { PageHeader, Pill } from "@/components/shared/bits";
import { ListFrame, Pager, ReasonAction, Toolbar, useAdminList } from "@/features/admin/kit";
import { cn } from "@/lib/utils";

function HideToggle({ hidden, kind, id, onDone }: { hidden: boolean; kind: "wanted" | "comments"; id: string; onDone: () => void }) {
  const what = kind === "wanted" ? "post" : "comment";
  return hidden
    ? <ReasonAction trigger={<Button size="sm" variant="outline"><Eye className="size-4" /> Restore</Button>} title={`Restore this ${what}?`} path={`/admin/${kind}/${id}/restore`} required={false} confirmLabel="Restore" onDone={onDone} />
    : <ReasonAction trigger={<Button size="sm" variant="outline" className="text-destructive"><EyeOff className="size-4" /> Hide</Button>} title={`Hide this ${what}?`} description="The author is notified with your reason." path={`/admin/${kind}/${id}/hide`} confirmLabel="Hide" destructive onDone={onDone} />;
}

export default function AdminWanted() {
  const l = useAdminList("/admin/wanted");
  const d = l.query.data;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Wanted posts" description="Moderate community requests and their public comments." />
      <Toolbar q={l.q} setQ={l.setQ} status={l.status} setStatus={l.setStatus} placeholder="Search titles" statuses={[["", "All"], ["ACTIVE", "Open"], ["FULFILLED", "Fulfilled"], ["EXPIRED", "Expired"], ["HIDDEN", "Hidden"]]} />
      <ListFrame loading={l.query.isLoading} empty={!d?.items.length}>
        <ul className="divide-y">
          {d?.items.map((w: any) => (
            <li key={w.id} className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/wanted/${w.id}`} className="font-medium hover:text-primary">{w.title}</Link>
                  <div className="text-xs text-muted-foreground">{w.author.name} · {areaLabel(w.area)} · {ago(w.createdAt)}</div>
                </div>
                {w.hiddenAt ? <Pill tone="red">hidden</Pill> : <Pill tone={w.status === "ACTIVE" ? "green" : "gray"}>{w.status.toLowerCase()}</Pill>}
                <Button size="sm" variant="ghost" disabled={!w.comments.length} onClick={() => setOpen(open === w.id ? null : w.id)}>
                  {w.comments.length} comments <ChevronDown className={cn("size-4 transition", open === w.id && "rotate-180")} />
                </Button>
                <HideToggle hidden={!!w.hiddenAt} kind="wanted" id={w.id} onDone={l.refresh} />
              </div>
              {w.hiddenReason && <p className="mt-1 text-xs text-muted-foreground">Reason: {w.hiddenReason}</p>}
              {open === w.id && (
                <ul className="mt-3 space-y-2 border-l-2 pl-4">
                  {w.comments.map((c: any) => (
                    <li key={c.id} className="flex items-start gap-3 text-sm">
                      <div className="min-w-0 flex-1"><span className="font-medium">{c.author.name}</span> <span className="text-xs text-muted-foreground">{ago(c.createdAt)}</span>{c.hiddenAt && <Pill tone="red" className="ml-2">hidden</Pill>}<p className="text-muted-foreground">{c.body}</p></div>
                      <HideToggle hidden={!!c.hiddenAt} kind="comments" id={c.id} onDone={l.refresh} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </ListFrame>
      <Pager data={d} page={l.page} setPage={l.setPage} />
    </div>
  );
}
