"use client";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/providers/auth";
import { AuthShell } from "@/features/authentication/auth-shell";
import { VerifyCodeForm } from "@/features/authentication/verify-code";

export default function VerifyEmailPage() {
  const { me, loading: isLoading } = useMe();
  return (
    <AuthShell title="Verify your email" subtitle="Verified members can share and request items.">
      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="animate-spin" /> Loading…</div>
      ) : !me ? (
        <div className="space-y-4">
          <p className="text-muted-foreground">Sign in to enter your verification code.</p>
          <Button asChild className="rounded-full"><Link href="/sign-in?next=/verify-email">Sign in</Link></Button>
        </div>
      ) : me.emailVerified ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-free"><CheckCircle2 /> Your email is already verified.</div>
          <Button asChild className="rounded-full"><Link href="/listings/new">Share an item</Link></Button>
        </div>
      ) : (
        <div className="space-y-6">
          <VerifyCodeForm email={me.email} />
          <Button asChild variant="ghost" className="w-full rounded-full"><Link href="/dashboard">I&apos;ll do it later</Link></Button>
        </div>
      )}
    </AuthShell>
  );
}
