"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { ListingForm } from "@/features/listings/listing-form";
import { useMe } from "@/providers/auth";
import { PageHeader } from "@/components/shared/bits";

export default function NewListingPage() {
  const router = useRouter();
  const { me } = useMe();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <PageHeader eyebrow="Share an item" title="What would you like to share?" description="Give it away, sell it, or lend it to a neighbour." />
      {me && !me.emailVerified ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5"><ShieldAlert className="mt-0.5 size-5 text-amber-600" /><div><div className="font-semibold">Verify your email first</div><p className="text-sm text-muted-foreground">Only verified members can share items. <Link href="/verify-email" className="font-medium text-primary underline">Verify now</Link></p></div></div>
      ) : (
        <ListingForm onSaved={(id) => router.push(`/items/${id}`)} />
      )}
    </div>
  );
}
