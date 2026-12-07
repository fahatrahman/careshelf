"use client";
import { Flag, ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { REPORT_REASONS, REPORT_REASON_LABELS, MAX_LISTING_IMAGES, type ReportTarget } from "@careshelf/contracts";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, post, uploadImage } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Button that asks for confirmation, runs an async action and shows a toast. */
export function ConfirmAction({
  trigger, title, description, confirmLabel = "Confirm", onConfirm, destructive, success,
}: { trigger: ReactNode; title: string; description?: string; confirmLabel?: string; onConfirm: () => Promise<unknown>; destructive?: boolean; success?: string }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={cn(destructive && "bg-destructive text-white hover:bg-destructive/90")}
            disabled={busy}
            onClick={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await onConfirm();
                if (success) toast.success(success);
                setOpen(false);
              } catch (err) {
                toast.error(errorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Loader2 className="size-4 animate-spin" />} {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ReportDialog({ targetType, targetId, label = "Report", className }: { targetType: ReportTarget; targetId: string; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("SPAM");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className={cn("text-muted-foreground hover:text-destructive", className)}>
          <Flag className="size-4" /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report a problem</DialogTitle>
          <DialogDescription>An Admin will review it. Reports are confidential.</DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason} onValueChange={setReason} className="grid grid-cols-2 gap-2">
          {REPORT_REASONS.map((r) => (
            <Label key={r} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm font-normal", reason === r && "border-primary bg-primary/5")}>
              <RadioGroupItem value={r} /> {REPORT_REASON_LABELS[r]}
            </Label>
          ))}
        </RadioGroup>
        <Textarea placeholder="Anything else the Admin should know? (optional)" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await post("/reports", { targetType, targetId, reason, details: details || undefined });
                toast.success("Report sent. Thank you for keeping CareShelf safe.");
                setOpen(false);
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Loader2 className="size-4 animate-spin" />} Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ImageUploader({ value, onChange, max = MAX_LISTING_IMAGES }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const room = max - value.length;
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, room)) {
        if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} is larger than 5 MB`); continue; }
        urls.push(await uploadImage(f));
      }
      onChange([...value, ...urls]);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
      {value.map((url, i) => (
        <div key={url} className="group relative aspect-square overflow-hidden rounded-xl border bg-muted">
          <img src={url} alt="" className="size-full object-cover" />
          {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1.5 text-[10px] font-semibold">Cover</span>}
          <button type="button" onClick={() => onChange(value.filter((v) => v !== url))} className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-background/90 opacity-0 shadow transition group-hover:opacity-100" aria-label="Remove photo">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      {value.length < max && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); handle(e.dataTransfer.files); }}
          className="grid aspect-square place-items-center rounded-xl border-2 border-dashed text-muted-foreground transition hover:border-primary hover:bg-primary/5 hover:text-primary"
        >
          {busy ? <Loader2 className="size-6 animate-spin" /> : <span className="flex flex-col items-center gap-1 text-xs"><ImagePlus className="size-6" />Add photo</span>}
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => handle(e.target.files)} />
    </div>
  );
}
