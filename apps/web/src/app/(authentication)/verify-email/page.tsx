"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, MailWarning, XCircle } from "lucide-react";
import { motion } from "motion/react";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorMessage, post } from "@/lib/api";
import { useMe } from "@/providers/auth";
import { AuthShell, DevLink } from "@/features/authentication/auth-shell";

function Verify() {
  const token = useSearchParams().get("token");
  const qc = useQueryClient();
  const { me } = useMe();
  const [state, setState] = useState<"idle" | "busy" | "ok" | "fail">(token ? "busy" : "idle");
  const [msg, setMsg] = useState("");
  const [devLink, setDevLink] = useState<string>();
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    post("/auth/verify-email", { token })
      .then(() => { setState("ok"); qc.invalidateQueries({ queryKey: ["me"] }); })
      .catch((e) => { setState("fail"); setMsg(errorMessage(e)); });
  }, [token, qc]);

  if (state === "busy") return <div className="flex items-center gap-2"><Loader2 className="animate-spin" /> Verifying…</div>;
  if (state === "ok")
    return (
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-4">
        <CheckCircle2 className="size-14 text-free" />
        <p className="text-lg font-semibold">Your email is verified!</p>
        <Button asChild className="rounded-full"><Link href="/listings/new">Share your first item</Link></Button>
      </motion.div>
    );
  return (
    <div className="space-y-4">
      {state === "fail" ? <div className="flex items-center gap-2 text-destructive"><XCircle /> {msg}</div> : <div className="flex items-center gap-2 text-muted-foreground"><MailWarning /> Open the link we emailed you, or send a new one.</div>}
      {me && !me.emailVerified && (
        <Button className="rounded-full" onClick={async () => { try { const r = await post("/auth/resend-verification"); setDevLink(r.devLink); toast.success("A new link is on its way"); } catch (e) { toast.error(errorMessage(e)); } }}>Send a new verification link</Button>
      )}
      {me?.emailVerified && <p className="text-free">Your email is already verified.</p>}
      {!me && <Button asChild variant="outline" className="rounded-full"><Link href="/sign-in?next=/verify-email">Sign in to resend</Link></Button>}
      <DevLink url={devLink} label="Verify my email" />
    </div>
  );
}

export default function VerifyEmailPage() {
  return <AuthShell title="Verify your email"><Suspense><Verify /></Suspense></AuthShell>;
}
