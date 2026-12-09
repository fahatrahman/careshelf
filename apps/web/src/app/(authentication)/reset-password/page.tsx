"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { errorMessage, post } from "@/lib/api";
import { AuthShell } from "@/features/authentication/auth-shell";

function Reset() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (done) return <div className="space-y-4"><p className="text-free">Password updated. Please sign in with your new password.</p><Button asChild className="rounded-full"><Link href="/sign-in">Sign in</Link></Button></div>;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await post("/auth/reset-password", { token, password }); setDone(true); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); } }}>
      <div className="space-y-2"><Label>New password</Label><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} className="h-11" /><p className="text-xs text-muted-foreground">8+ characters with a letter and a number.</p></div>
      <Button type="submit" className="h-11 w-full rounded-full" disabled={busy || !token}>{busy && <Loader2 className="size-4 animate-spin" />} Set new password</Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return <AuthShell title="Choose a new password"><Suspense><Reset /></Suspense></AuthShell>;
}
