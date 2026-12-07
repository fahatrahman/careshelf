"use client";
import Link from "next/link";
import { Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { post } from "@/lib/api";
import { areaLabel, day } from "@/lib/format";
import { ConfirmAction } from "@/components/shared/actions";
import { PageHeader, Pill, UserAvatar } from "@/components/shared/bits";
import { ListFrame, Pager, ReasonAction, Toolbar, useAdminList } from "@/features/admin/kit";

export default function AdminUsers() {
  const l = useAdminList("/admin/users");
  const d = l.query.data;
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Members" description="Suspending a member hides their listings and passes any item offered to them to the next person in the queue." />
      <Toolbar q={l.q} setQ={l.setQ} status={l.status} setStatus={l.setStatus} placeholder="Name or email" statuses={[["", "All"], ["ACTIVE", "Active"], ["SUSPENDED", "Suspended"], ["DELETED", "Deleted"]]} />
      <ListFrame loading={l.query.isLoading} empty={!d?.items.length}>
        <Table>
          <TableHeader><TableRow><TableHead>Member</TableHead><TableHead>Area</TableHead><TableHead>Status</TableHead><TableHead>Listings</TableHead><TableHead>Joined</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {d?.items.map((u: any) => (
              <TableRow key={u.id}>
                <TableCell>
                  <Link href={`/members/${u.id}`} className="flex items-center gap-3 hover:text-primary">
                    <UserAvatar name={u.name} className="size-8" />
                    <div><div className="font-medium">{u.name} {u.role === "ADMIN" && <Pill tone="violet">admin</Pill>}</div><div className="text-xs text-muted-foreground">{u.email}</div></div>
                  </Link>
                </TableCell>
                <TableCell>{areaLabel(u.area)}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <Pill tone={u.status === "ACTIVE" ? "green" : u.status === "DELETED" ? "gray" : "red"}>{u.status.toLowerCase()}</Pill>
                    {!u.emailVerifiedAt && <Pill tone="amber">unverified</Pill>}
                    {u.suspendedReason && <span className="max-w-48 truncate text-xs text-muted-foreground" title={u.suspendedReason}>{u.suspendedReason}</span>}
                  </div>
                </TableCell>
                <TableCell>{u._count.listings}</TableCell>
                <TableCell className="text-muted-foreground">{day(u.createdAt)}</TableCell>
                <TableCell className="text-right">
                  {u.role !== "ADMIN" && u.status !== "DELETED" && (u.status === "ACTIVE" ? (
                    <ReasonAction trigger={<Button size="sm" variant="outline" className="text-destructive"><Ban className="size-4" /> Suspend</Button>} title={`Suspend ${u.name}?`} description="They will be signed out and cannot use CareShelf until reactivated." path={`/admin/users/${u.id}/suspend`} confirmLabel="Suspend" destructive onDone={l.refresh} />
                  ) : (
                    <ConfirmAction trigger={<Button size="sm" variant="outline"><RotateCcw className="size-4" /> Reactivate</Button>} title={`Reactivate ${u.name}?`} onConfirm={() => post(`/admin/users/${u.id}/reactivate`).then(l.refresh)} success="Member reactivated" />
                  ))}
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
