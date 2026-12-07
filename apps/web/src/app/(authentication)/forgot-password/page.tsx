"use client";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage, post } from "@/lib/api";
import { AuthShell, DevLink } from "@/features/authentication/auth-shell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ message: string; devLink?: string } | null>(null);
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link to set a new one.">
      {sent ? (
        <div className="space-y-4"><p className="text-muted-foreground">{sent.message}</p><DevLink url={sent.devLink} label="Set a new password" /><Button asChild variant="outline" className="rounded-full"><Link href="/sign-in">Back to sign in</Link></Button></div>
      ) : (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { setSent(await post("/auth/forgot-password", { email })); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); } }}>
          <div className="space-y-2"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11" /></div>
          <Button type="submit" className="h-11 w-full rounded-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}
