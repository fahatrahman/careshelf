"use client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dayTime } from "@/lib/format";
import { PageHeader } from "@/components/shared/bits";
import { ListFrame, Pager, Toolbar, useAdminList } from "@/features/admin/kit";

export default function AuditLog() {
  const l = useAdminList("/admin/audit-log");
  const d = l.query.data;
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Audit log" description="Every moderation action and every conversation viewed during an investigation is recorded here." />
      <Toolbar q={l.q} setQ={l.setQ} status="" setStatus={() => {}} statuses={[["", "All actions"]]} placeholder="Filter by action, e.g. HIDDEN" />
      <ListFrame loading={l.query.isLoading} empty={!d?.items.length}>
        <Table>
          <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Admin</TableHead><TableHead>Action</TableHead><TableHead>Target</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
          <TableBody>
            {d?.items.map((a: any) => (
              <TableRow key={a.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{dayTime(a.createdAt)}</TableCell>
                <TableCell>{a.actor?.name ?? "System"}</TableCell>
                <TableCell><span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">{a.action}</span></TableCell>
                <TableCell className="text-xs"><div>{a.targetType}</div><div className="font-mono text-muted-foreground">{a.targetId}</div></TableCell>
                <TableCell className="max-w-72 truncate font-mono text-xs text-muted-foreground" title={a.details ? JSON.stringify(a.details) : ""}>{a.details ? JSON.stringify(a.details) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListFrame>
      <Pager data={d} page={l.page} setPage={l.setPage} />
    </div>
  );
}
