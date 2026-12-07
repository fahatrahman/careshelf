"use client";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { areaLabel, day, taka } from "@/lib/format";
import { listingStatusLabel } from "@careshelf/contracts";
import { PageHeader, Pill, TypeBadge } from "@/components/shared/bits";
import { ListFrame, Pager, ReasonAction, Toolbar, useAdminList } from "@/features/admin/kit";

export default function AdminListings() {
  const l = useAdminList("/admin/listings");
  const d = l.query.data;
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Listings" description="Hiding a listing removes it from public view and cancels its queue." />
      <Toolbar q={l.q} setQ={l.setQ} status={l.status} setStatus={l.setStatus} placeholder="Search titles" statuses={[["", "All"], ["PUBLISHED", "Published"], ["RESERVED", "Reserved"], ["COMPLETED", "Completed"], ["HIDDEN", "Hidden"]]} />
      <ListFrame loading={l.query.isLoading} empty={!d?.items.length}>
        <Table>
          <TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Owner</TableHead><TableHead>Status</TableHead><TableHead>Posted</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {d?.items.map((x: any) => (
              <TableRow key={x.id}>
                <TableCell>
                  <Link href={`/items/${x.id}`} className="flex items-center gap-3 hover:text-primary">
                    {x.imageUrl ? <img src={x.imageUrl} alt="" className="size-11 rounded-lg object-cover" /> : <div className="size-11 rounded-lg bg-muted" />}
                    <div className="min-w-0"><div className="max-w-56 truncate font-medium">{x.title}</div><div className="flex items-center gap-2 text-xs text-muted-foreground"><TypeBadge type={x.type} />{areaLabel(x.area)}{x.type === "PAID" && ` · ${taka(x.price)}`}</div></div>
                  </Link>
                </TableCell>
                <TableCell>{x.owner?.name}</TableCell>
                <TableCell>
                  {x.hidden ? <div className="flex flex-col gap-1"><Pill tone="red">hidden</Pill><span className="max-w-48 truncate text-xs text-muted-foreground" title={x.hiddenReason}>{x.hiddenReason}</span></div> : <Pill tone={x.status === "PUBLISHED" ? "green" : "gray"}>{listingStatusLabel(x.status, x.type)}</Pill>}
                </TableCell>
                <TableCell className="text-muted-foreground">{day(x.createdAt)}</TableCell>
                <TableCell className="text-right">
                  {x.hidden
                    ? <ReasonAction trigger={<Button size="sm" variant="outline"><Eye className="size-4" /> Restore</Button>} title="Restore this listing?" path={`/admin/listings/${x.id}/restore`} required={false} confirmLabel="Restore" onDone={l.refresh} />
                    : <ReasonAction trigger={<Button size="sm" variant="outline" className="text-destructive"><EyeOff className="size-4" /> Hide</Button>} title="Hide this listing?" description="The owner is notified with your reason. Anyone queued is told it is no longer available." path={`/admin/listings/${x.id}/hide`} confirmLabel="Hide" destructive onDone={l.refresh} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListFrame>
      <Pager data={d} page={l.page} setPage={l.setPage} />
    </div>
  );
}
