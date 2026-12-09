"use client";
import { KeyRound, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { changePasswordSchema } from "@careshelf/contracts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Section } from "@/components/shared/bits";
import { errorMessage, post } from "@/lib/api";
import { FieldError } from "./auth-shell";

/** `hasPassword` is false for members who joined with Google: they set a first password without a current one. */
export function ChangePasswordSection({ hasPassword = true, onChanged }: { hasPassword?: boolean; onChanged?: () => void }) {
  const empty = { currentPassword: "", newPassword: "", confirm: "" };
  const [v, setV] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <Section title={hasPassword ? "Change password" : "Set a password"}>
      {!hasPassword && <p className="-mt-2 mb-4 text-sm text-muted-foreground">You joined with Google. Set a password if you also want to sign in with your email.</p>}
      <form
        className="grid gap-4 sm:max-w-md"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = changePasswordSchema.safeParse(hasPassword ? v : { newPassword: v.newPassword });
          const errs: Record<string, string> = parsed.success ? {} : Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
          if (hasPassword && !v.currentPassword) errs.currentPassword = "Enter your current password";
          if (v.newPassword !== v.confirm) errs.confirm = "Passwords do not match";
          setErrors(errs);
          if (Object.keys(errs).length) return;
          setBusy(true);
          try {
            await post("/auth/change-password", hasPassword ? { currentPassword: v.currentPassword, newPassword: v.newPassword } : { newPassword: v.newPassword });
            setV(empty);
            toast.success(hasPassword ? "Password changed. Your other devices were signed out." : "Password set. You can now also sign in with your email.");
            onChanged?.();
          } catch (err) { toast.error(errorMessage(err)); }
          finally { setBusy(false); }
        }}
      >
        {hasPassword && <div className="space-y-2"><Label>Current password</Label><PasswordInput autoComplete="current-password" value={v.currentPassword} onChange={set("currentPassword")} /><FieldError msg={errors.currentPassword} /></div>}
        <div className="space-y-2"><Label>New password</Label><PasswordInput autoComplete="new-password" value={v.newPassword} onChange={set("newPassword")} /><FieldError msg={errors.newPassword} /><p className="text-xs text-muted-foreground">8+ characters with a letter and a number.</p></div>
        <div className="space-y-2"><Label>Confirm new password</Label><PasswordInput autoComplete="new-password" value={v.confirm} onChange={set("confirm")} /><FieldError msg={errors.confirm} /></div>
        <div><Button type="submit" className="rounded-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} {hasPassword ? "Update password" : "Set password"}</Button></div>
      </form>
    </Section>
  );
}

export function DeleteAccountSection({ hasPassword = true }: { hasPassword?: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = (!hasPassword || password) && confirm.trim().toUpperCase() === "DELETE";
  return (
    <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
      <h2 className="text-lg font-semibold text-destructive">Delete account</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Your profile, listings and Wanted posts are removed, and you are taken out of every queue. Past exchanges, payments and reviews stay for the other members&apos; records but show &ldquo;Deleted member&rdquo;. This cannot be undone.
      </p>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setPassword(""); setConfirm(""); } }}>
        <DialogTrigger asChild><Button variant="destructive" className="mt-4 rounded-full"><Trash2 className="size-4" /> Delete my account</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>Finish any ongoing handovers, loans or payments first. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {hasPassword && <div className="space-y-2"><Label>Your password</Label><PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
            <div className="space-y-2"><Label>Type <b>DELETE</b> to confirm</Label><Input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!ready || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await post("/auth/delete-account", hasPassword ? { password, confirm } : { confirm });
                  toast.success("Your account was deleted");
                  // A full page load clears every cached private page.
                  setTimeout(() => window.location.replace("/"), 600);
                } catch (err) { toast.error(errorMessage(err)); setBusy(false); }
              }}
            >
              {busy && <Loader2 className="size-4 animate-spin" />} Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
