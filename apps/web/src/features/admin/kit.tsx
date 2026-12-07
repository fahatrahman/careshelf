"use client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage, post, qs } from "@/lib/api";
import { cn } from "@/lib/utils";

export type Page<T = any> = { items: T[]; total: number; page: number; pageSize: number };

/** Paged, filterable admin list backed by an /admin endpoint. */
export function useAdminList(path: string, initialStatus = "") {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const key = ["admin", path, q, status, page];
  const query = useQuery({ queryKey: key, queryFn: () => api<Page>(`${path}${qs({ q: q || undefined, status: status || undefined, page })}`), placeholderData: keepPreviousData });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });
  return { q, setQ: (v: string) => { setQ(v); setPage(1); }, status, setStatus: (v: string) => { setStatus(v); setPage(1); }, page, setPage, query, refresh };
}

export function Toolbar({ q, setQ, status, setStatus, statuses, placeholder = "Search…" }: { q?: string; setQ?: (v: string) => void; status: string; setStatus: (v: string) => void; statuses: [string, string][]; placeholder?: string }) {
  const [draft, setDraft] = useState(q ?? "");
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {setQ && (
        <form onSubmit={(e) => { e.preventDefault(); setQ(draft.trim()); }} className="relative w-full max-w-xs">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} className="rounded-full pl-9" />
        </form>
      )}
      {statuses.length > 1 && <div className="flex flex-wrap gap-1 rounded-full border bg-muted/40 p-1">
        {statuses.map(([v, l]) => (
          <button key={v} onClick={() => setStatus(v)} className={cn("rounded-full px-3 py-1 text-sm font-medium transition", status === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{l}</button>
        ))}
      </div>}
    </div>
  );
}

export function ListFrame({ loading, empty, children }: { loading: boolean; empty: boolean; children: ReactNode }) {
  if (loading) return <Skeleton className="h-72 rounded-2xl" />;
  if (empty) return <div className="rounded-2xl border border-dashed p-12 text-center text-muted-foreground">Nothing here.</div>;
  return <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">{children}</div>;
}

export function Pager({ data, page, setPage }: { data?: Page; page: number; setPage: (n: number) => void }) {
  if (!data) return null;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>{data.total} total</span>
      <div className="flex items-center gap-2">
        <Button size="icon" variant="outline" className="size-8" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous"><ChevronLeft /></Button>
        <span>Page {page} of {pages}</span>
        <Button size="icon" variant="outline" className="size-8" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next"><ChevronRight /></Button>
      </div>
    </div>
  );
}

/** Asks for a reason, then POSTs { reason } to the given path. */
export function ReasonAction({ trigger, title, description, path, required = true, onDone, confirmLabel = "Confirm", destructive, extra, textField = "reason" }: { extra?: Record<string, unknown>; textField?: string; trigger: ReactNode; title: string; description?: string; path: string; required?: boolean; onDone: () => void; confirmLabel?: string; destructive?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await post(path, { ...extra, ...(reason.trim() ? { [textField]: reason.trim() } : {}) }); toast.success("Done"); setOpen(false); setReason(""); onDone(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={required ? "Reason (shown to the member and kept in the audit log)" : "Note (optional)"} maxLength={500} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={submit} disabled={busy || (required && reason.trim().length < 3)}>{busy && <Loader2 className="size-4 animate-spin" />}{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
