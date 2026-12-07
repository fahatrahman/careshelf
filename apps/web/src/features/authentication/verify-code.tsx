"use client";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { errorMessage, post } from "@/lib/api";

const LEN = 6;

/** Six separate digit boxes. Typing moves forward, Backspace moves back, and pasting a whole code fills every box. */
export function CodeInput({ value, onChange, onComplete, disabled, invalid }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; disabled?: boolean; invalid?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, LEN);
    onChange(clean);
    if (clean.length === LEN) onComplete?.(clean);
    refs.current[Math.min(clean.length, LEN - 1)]?.focus();
  };
  return (
    <motion.div className="flex justify-between gap-2" animate={invalid ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.4 }}>
      {Array.from({ length: LEN }, (_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1}`}
          disabled={disabled}
          value={value[i] ?? ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const typed = e.target.value.replace(/\D/g, "");
            if (!typed) return;
            if (typed.length > 1) return set(value.slice(0, i) + typed);
            set((value.slice(0, i) + typed + value.slice(i + 1)).slice(0, LEN));
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              const at = value[i] ? i : i - 1;
              if (at < 0) return;
              onChange(value.slice(0, at) + value.slice(at + 1));
              refs.current[at]?.focus();
            } else if (e.key === "ArrowLeft") refs.current[i - 1]?.focus();
            else if (e.key === "ArrowRight") refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => { e.preventDefault(); set(e.clipboardData.getData("text")); }}
          className={cn(
            "h-14 w-full min-w-0 rounded-xl border bg-background text-center text-2xl font-bold tabular-nums shadow-sm transition outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60",
            invalid && "border-destructive",
          )}
        />
      ))}
    </motion.div>
  );
}

function DevCode({ code }: { code?: string }) {
  if (!code) return null;
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
      <div className="font-semibold text-amber-800 dark:text-amber-200">Demo mode — email sending is off</div>
      <p className="mt-1 text-muted-foreground">Normally this code arrives by email. Your code is <b className="font-mono tracking-widest text-foreground">{code}</b></p>
    </div>
  );
}

/** Code entry, resend with a one-minute wait, and a success state. */
export function VerifyCodeForm({ email, initialDevCode, justSent, onVerified }: { email: string; initialDevCode?: string; justSent?: boolean; onVerified?: () => void }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const [devCode, setDevCode] = useState(initialDevCode);
  const [wait, setWait] = useState(justSent ? 60 : 0);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  async function submit(c = code) {
    if (c.length !== LEN || busy) return;
    setBusy(true); setError("");
    try {
      await post("/auth/verify-email", { code: c });
      setOk(true);
      await qc.invalidateQueries({ queryKey: ["me"] });
      onVerified?.();
    } catch (e) { setError(errorMessage(e)); setCode(""); }
    finally { setBusy(false); }
  }

  if (ok)
    return (
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-3 rounded-2xl border border-free/30 bg-free/10 p-4">
        <CheckCircle2 className="size-8 text-free" />
        <div><div className="font-semibold">Email verified</div><div className="text-sm text-muted-foreground">You can now share and request items.</div></div>
      </motion.div>
    );

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <p className="text-sm text-muted-foreground">Enter the 6-digit code we emailed to <b className="text-foreground">{email}</b>. It expires in 15 minutes.</p>
      <CodeInput value={code} onChange={(v) => { setCode(v); setError(""); }} onComplete={submit} disabled={busy} invalid={!!error} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="h-11 w-full rounded-full" disabled={busy || code.length !== LEN}>{busy && <Loader2 className="size-4 animate-spin" />} Verify email</Button>
      <div className="text-center text-sm text-muted-foreground">
        Didn&apos;t get it? Check spam, or{" "}
        <button
          type="button"
          disabled={wait > 0}
          className="font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
          onClick={async () => {
            try { const r = await post<{ devCode?: string }>("/auth/resend-verification"); setDevCode(r.devCode); setWait(60); setCode(""); setError(""); toast.success("A new code is on its way"); }
            catch (e) { toast.error(errorMessage(e)); }
          }}
        >
          {wait > 0 ? `send a new code in ${wait}s` : "send a new code"}
        </button>
      </div>
      <DevCode code={devCode} />
    </form>
  );
}
