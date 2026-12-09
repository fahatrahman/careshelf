"use client";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MailCheck } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { AREAS, signUpSchema } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, errorMessage, post } from "@/lib/api";
import { areaLabel } from "@/lib/format";
import { AuthShell, FieldError } from "@/features/authentication/auth-shell";
import { VerifyCodeForm } from "@/features/authentication/verify-code";
import { GoogleSignIn } from "@/features/authentication/google-button";

export default function SignUpPage() {
  const qc = useQueryClient();
  const [v, setV] = useState({ name: "", email: "", password: "", area: "DHAKA" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ email: string; devCode?: string } | null>(null);
  const set = (k: keyof typeof v) => (e: any) => setV((s) => ({ ...s, [k]: typeof e === "string" ? e : e.target.value }));

  if (done)
    return (
      <AuthShell title="Check your email" subtitle="One last step: confirm it's really you.">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-5">
          <div className="grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary"><MailCheck className="size-8" /></div>
          <VerifyCodeForm email={done.email} initialDevCode={done.devCode} justSent />
          <Button asChild variant="outline" className="w-full rounded-full"><Link href="/dashboard">Go to my dashboard</Link></Button>
        </motion.div>
      </AuthShell>
    );

  return (
    <AuthShell title="Join CareShelf" subtitle="Free forever. Takes less than a minute.">
      <div className="mb-4"><GoogleSignIn /></div>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = signUpSchema.safeParse(v);
          if (!parsed.success) {
            setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
            return;
          }
          setErrors({});
          setBusy(true);
          try {
            const res = await post("/auth/sign-up", v);
            await qc.invalidateQueries({ queryKey: ["me"] });
            setDone({ email: res.user.email, devCode: res.devCode });
          } catch (err) {
            if (err instanceof ApiError && err.issues) setErrors(Object.fromEntries(err.issues.map((i) => [i.path, i.message])));
            toast.error(errorMessage(err));
          } finally { setBusy(false); }
        }}
      >
        <div className="space-y-2"><Label>Full name</Label><Input value={v.name} onChange={set("name")} className="h-11" autoComplete="name" /><FieldError msg={errors.name} /></div>
        <div className="space-y-2"><Label>Email</Label><Input type="email" value={v.email} onChange={set("email")} className="h-11" autoComplete="email" /><FieldError msg={errors.email} /></div>
        <div className="space-y-2"><Label>Password</Label><PasswordInput value={v.password} onChange={set("password")} className="h-11" autoComplete="new-password" /><FieldError msg={errors.password} /><p className="text-xs text-muted-foreground">8+ characters with a letter and a number.</p></div>
        <div className="space-y-2">
          <Label>Your area</Label>
          <Select value={v.area} onValueChange={set("area")}><SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger><SelectContent>{AREAS.map((a) => <SelectItem key={a} value={a}>{areaLabel(a)}</SelectItem>)}</SelectContent></Select>
        </div>
        <Button type="submit" className="h-11 w-full rounded-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Create account</Button>
        <p className="text-center text-xs text-muted-foreground">By joining you agree to our <Link href="/terms" className="underline hover:text-foreground">Terms</Link> and <Link href="/privacy" className="underline hover:text-foreground">Privacy policy</Link>.</p>
        <p className="text-center text-sm text-muted-foreground">Already a member? <Link href="/sign-in" className="font-medium text-primary hover:underline">Sign in</Link></p>
      </form>
    </AuthShell>
  );
}
