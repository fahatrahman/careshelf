"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { errorMessage, post } from "@/lib/api";
import { AuthShell } from "@/features/authentication/auth-shell";
import { googleErrorText, GoogleSignIn } from "@/features/authentication/google-button";

function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const next = params.get("next");
  const error = params.get("error");
  const reason = params.get("reason");
  useEffect(() => {
    const msg = googleErrorText(error, reason);
    if (msg) toast.error(msg.title, { id: "google-error", description: msg.description, duration: 8000 });
  }, [error, reason]);
  return (
    <div className="space-y-4">
    <GoogleSignIn next={next} />
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const { user } = await post("/auth/sign-in", { email, password });
          qc.setQueryData(["me"], user);
          await qc.invalidateQueries();
          toast.success(`Welcome back, ${user.name.split(" ")[0]}!`);
          router.push(next && next.startsWith("/") ? next : user.role === "ADMIN" ? "/admin/dashboard" : "/dashboard");
        } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
      }}
    >
      <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11" /></div>
      <div className="space-y-2">
        <div className="flex justify-between"><Label htmlFor="password">Password</Label><Link href="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link></div>
        <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required className="h-11" />
      </div>
      <Button type="submit" className="h-11 w-full rounded-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Sign in</Button>
      <p className="text-center text-sm text-muted-foreground">New here? <Link href="/sign-up" className="font-medium text-primary hover:underline">Create an account</Link></p>
    </form>
    </div>
  );
}

export default function SignInPage() {
  return <AuthShell title="Welcome back" subtitle="Sign in to share and request items."><Suspense><SignInForm /></Suspense></AuthShell>;
}
