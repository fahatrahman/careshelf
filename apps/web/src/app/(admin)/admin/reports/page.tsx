"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Eye, EyeOff, Loader2, MessagesSquare, Scale, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { REPORT_REASON_LABELS, type ReportReason } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage, patch, post } from "@/lib/api";
import { ago, dayTime } from "@/lib/format";
import { PageHeader, Pill } from "@/components/shared/bits";
import { ListFrame, Pager, ReasonAction, Toolbar, useAdminList } from "@/features/admin/kit";

const statusTone = (s: string) => (s === "OPEN" ? "red" : s === "IN_REVIEW" ? "amber" : s === "RESOLVED" ? "green" : "gray");
const TARGET_LABEL: Record<string, string> = { LISTING: "Listing", WANTED_POST: "Wanted post", COMMENT: "Comment", USER: "Member", EXCHANGE: "Exchange", CONVERSATION: "Conversation" };
const HIDE_PATH: Record<string, (id: string) => [string, string]> = {
  LISTING: (id) => [`/admin/listings/${id}/hide`, `/admin/listings/${id}/restore`],
  WANTED_POST: (id) => [`/admin/wanted/${id}/hide`, `/admin/wanted/${id}/restore`],
  COMMENT: (id) => [`/admin/comments/${id}/hide`, `/admin/comments/${id}/restore`],
  USER: (id) => [`/admin/users/${id}/suspend`, `/admin/users/${id}/reactivate`],
};

function CloseReport({ id, status, onDone }: { id: string; status: "RESOLVED" | "DISMISSED"; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await patch(`/admin/reports/${id}`, { status, resolution: text.trim() || undefined }); toast.success(`Report ${status.toLowerCase()}`); setOpen(false); onDone(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={status === "RESOLVED" ? "default" : "outline"}>{status === "RESOLVED" ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}{status === "RESOLVED" ? "Resolve" : "Dismiss"}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{status === "RESOLVED" ? "Resolve report" : "Dismiss report"}</DialogTitle><DialogDescription>The reporter is notified with this note.</DialogDescription></DialogHeader>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="What was done (optional)" maxLength={1000} />
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={go} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Confirm</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConversationViewer({ reportId }: { reportId: string }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["admin", "report-conv", reportId], queryFn: () => api<any[]>(`/admin/reports/${reportId}/conversation`), enabled: open });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><MessagesSquare className="size-4" /> View chat</Button></DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Conversation under investigation</DialogTitle><DialogDescription>This access has been recorded in the audit log.</DialogDescription></DialogHeader>
        {isLoading ? <Loader2 className="mx-auto animate-spin" /> : !data?.length ? <p className="text-sm text-muted-foreground">No conversation found (it may have been purged after 30 days).</p> : data.map((c) => (
          <div key={c.id} className="space-y-2">
            <div className="text-sm font-semibold">{c.memberA.name} ↔ {c.memberB.name}</div>
            <div className="space-y-1.5 rounded-xl border bg-muted/30 p-3">
              {c.messages.map((m: any) => (
                <div key={m.id} className="text-sm"><span className="font-medium">{m.sender?.name ?? "System"}</span> <span className="text-xs text-muted-foreground">{dayTime(m.createdAt)}</span><p className="whitespace-pre-line">{m.body}</p></div>
              ))}
              {!c.messages.length && <p className="text-sm text-muted-foreground">No messages.</p>}
            </div>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminReports() {
  const l = useAdminList("/admin/reports", "OPEN");
  const d = l.query.data;
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Reports" description="Review what members flagged, take action on the content, and close the report." />
      <Toolbar status={l.status} setStatus={l.setStatus} statuses={[["OPEN", "Open"], ["IN_REVIEW", "In review"], ["RESOLVED", "Resolved"], ["DISMISSED", "Dismissed"], ["", "All"]]} />
      <ListFrame loading={l.query.isLoading} empty={!d?.items.length}>
        <ul className="divide-y">
          {d?.items.map((r: any) => {
            const closed = r.status === "RESOLVED" || r.status === "DISMISSED";
            const hide = HIDE_PATH[r.targetType]?.(r.targetId);
            return (
              <li key={r.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={statusTone(r.status)}>{r.status.replace("_", " ").toLowerCase()}</Pill>
                  <Pill tone="violet">{TARGET_LABEL[r.targetType]}</Pill>
                  <span className="font-semibold">{REPORT_REASON_LABELS[r.reason as ReportReason] ?? r.reason}</span>
                  <span className="ml-auto text-xs text-muted-foreground">by {r.reporter.name} · {ago(r.createdAt)}</span>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3 text-sm">
                  {r.target ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.target.label}</span>
                      {r.target.hidden && <Pill tone="red">{r.targetType === "USER" ? "suspended" : "hidden"}</Pill>}
                      {r.target.status && <Pill tone={r.target.status === "DISPUTED" ? "red" : "gray"}>{r.target.status.toLowerCase().replace("_", " ")}</Pill>}
                      {r.target.link && <Link href={r.target.link} target="_blank" className="ml-auto inline-flex items-center gap-1 text-primary hover:underline">Open <ExternalLink className="size-3" /></Link>}
                    </div>
                  ) : <span className="text-muted-foreground">Target no longer exists.</span>}
                  {r.details && <p className="mt-2 text-muted-foreground">“{r.details}”</p>}
                </div>
                {r.resolution && <p className="text-sm"><span className="font-medium">Resolution:</span> {r.resolution} {r.handledBy && <span className="text-muted-foreground">— {r.handledBy.name}</span>}</p>}
                {!closed && (
                  <div className="flex flex-wrap gap-2">
                    {r.status === "OPEN" && <Button size="sm" variant="secondary" onClick={() => patch(`/admin/reports/${r.id}`, { status: "IN_REVIEW" }).then(l.refresh, (e) => toast.error(errorMessage(e)))}><Eye className="size-4" /> Mark in review</Button>}
                    {(r.targetType === "CONVERSATION" || r.targetType === "EXCHANGE") && <ConversationViewer reportId={r.id} />}
                    {hide && r.target && (r.target.hidden
                      ? <ReasonAction trigger={<Button size="sm" variant="outline"><Eye className="size-4" /> {r.targetType === "USER" ? "Reactivate" : "Restore"}</Button>} title="Undo moderation?" path={hide[1]} required={false} onDone={l.refresh} />
                      : <ReasonAction trigger={<Button size="sm" variant="outline" className="text-destructive"><EyeOff className="size-4" /> {r.targetType === "USER" ? "Suspend member" : "Hide content"}</Button>} title={r.targetType === "USER" ? "Suspend this member?" : "Hide this content?"} path={hide[0]} destructive onDone={l.refresh} />)}
                    {r.targetType === "EXCHANGE" && r.target?.status === "DISPUTED" && (
                      <>
                        <ReasonAction trigger={<Button size="sm" variant="outline"><Scale className="size-4" /> Mark exchange complete</Button>} title="Resolve dispute as completed?" description="The exchange is marked completed and both members can review." path={`/admin/exchanges/${r.targetId}/resolve`} required={false} onDone={l.refresh} confirmLabel="Complete" extra={{ outcome: "COMPLETE" }} textField="note" />
                        <ReasonAction trigger={<Button size="sm" variant="outline" className="text-destructive"><Scale className="size-4" /> Cancel exchange</Button>} title="Resolve dispute by cancelling?" description="The exchange is cancelled and the item returns to its queue." path={`/admin/exchanges/${r.targetId}/resolve`} required={false} onDone={l.refresh} confirmLabel="Cancel exchange" destructive extra={{ outcome: "CANCEL" }} textField="note" />
                      </>
                    )}
                    <div className="ml-auto flex gap-2"><CloseReport id={r.id} status="DISMISSED" onDone={l.refresh} /><CloseReport id={r.id} status="RESOLVED" onDone={l.refresh} /></div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </ListFrame>
      <Pager data={d} page={l.page} setPage={l.setPage} />
    </div>
  );
}
