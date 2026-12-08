"use client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AREAS } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage, patch, uploadImage } from "@/lib/api";
import { areaLabel, day } from "@/lib/format";
import { PageHeader, Pill, Section, Stars, UserAvatar } from "@/components/shared/bits";
import { ChangePasswordSection, DeleteAccountSection } from "@/features/authentication/account-security";

export default function ProfilePage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["profile"], queryFn: () => api("/users/me/profile") });
  const [v, setV] = useState({ name: "", area: "DHAKA", bio: "", phone: "", avatarUrl: "" });
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { if (data) setV({ name: data.name, area: data.area, bio: data.bio ?? "", phone: data.phone ?? "", avatarUrl: data.avatarUrl ?? "" }); }, [data]);
  if (isLoading || !data) return <div className="mx-auto max-w-3xl p-8"><Skeleton className="h-96 rounded-2xl" /></div>;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <PageHeader eyebrow="Profile" title="Your profile" action={<Button asChild variant="outline" className="rounded-full"><Link href={`/members/${data.id}`}>View public profile</Link></Button>} />
      <Section>
        <div className="mb-6 flex flex-wrap items-center gap-5">
          <button type="button" onClick={() => file.current?.click()} className="group relative">
            <UserAvatar name={v.name} src={v.avatarUrl} className="size-20 text-xl" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/40 text-white opacity-0 transition group-hover:opacity-100"><Camera className="size-5" /></span>
          </button>
          <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const url = await uploadImage(f); setV((s) => ({ ...s, avatarUrl: url })); } catch (err) { toast.error(errorMessage(err)); } }} />
          <div>
            <div className="text-lg font-semibold">{data.name}</div>
            <div className="text-sm text-muted-foreground">{data.email} {data.emailVerified ? <Pill tone="green">Verified</Pill> : <Link href="/verify-email"><Pill tone="amber">Not verified</Pill></Link>} {data.googleLinked && <Pill tone="gray">Google linked</Pill>}</div>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><Stars value={data.rating.average} /> {data.rating.count} reviews · joined {day(data.createdAt)}</div>
          </div>
        </div>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          try { await patch("/users/me/profile", v); toast.success("Profile saved"); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["profile"] }); }
          catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
        }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Name</Label><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
            <div className="space-y-2"><Label>Area</Label><Select value={v.area} onValueChange={(a) => setV({ ...v, area: a })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{AREAS.map((a) => <SelectItem key={a} value={a}>{areaLabel(a)}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="space-y-2"><Label>Mobile number <span className="text-muted-foreground">(private)</span></Label><Input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} placeholder="01XXXXXXXXX" /><p className="text-xs text-muted-foreground">Only shown to your approved exchange partner, never publicly.</p></div>
          <div className="space-y-2"><Label>About you</Label><Textarea value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} maxLength={500} placeholder="A line or two so neighbours know you" /></div>
          <Button type="submit" className="rounded-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save profile</Button>
        </form>
      </Section>
      <div className="mt-6 space-y-6">
        <ChangePasswordSection hasPassword={data.hasPassword} onChanged={() => qc.invalidateQueries({ queryKey: ["profile"] })} />
        <DeleteAccountSection hasPassword={data.hasPassword} />
      </div>
    </div>
  );
}
