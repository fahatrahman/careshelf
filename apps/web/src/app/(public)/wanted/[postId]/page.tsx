"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Loader2, MapPin, MessageCircle, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, del, errorMessage, post } from "@/lib/api";
import { ago, areaLabel, categoryLabel } from "@/lib/format";
import { useMe } from "@/providers/auth";
import { ConfirmAction, ReportDialog } from "@/components/shared/actions";
import { Pill, Section, TypeBadge, UserAvatar } from "@/components/shared/bits";

export default function WantedDetail() {
  const { postId } = useParams<{ postId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { me } = useMe();
  const { data: p, isLoading, error } = useQuery({ queryKey: ["wanted", postId, me?.id], queryFn: () => api(`/wanted/${postId}`) });
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["wanted", postId] });

  async function chat(otherUserId?: string) {
    if (!me) return router.push(`/sign-in?next=/wanted/${postId}`);
    try { const c = await post<{ id: string }>("/chats", { wantedPostId: postId, otherUserId }); router.push(`/chats/${c.id}`); }
    catch (e) { toast.error(errorMessage(e)); }
  }

  if (isLoading) return <div className="mx-auto max-w-3xl space-y-4 px-4 py-8"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40" /></div>;
  if (error || !p) return <div className="py-24 text-center"><h1 className="text-2xl font-bold">Post not found</h1><Button asChild className="mt-4 rounded-full"><Link href="/wanted">Back to Wanted</Link></Button></div>;
  const active = p.status === "ACTIVE" && !p.hidden;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border bg-gradient-to-br from-wanted/10 via-card to-card p-6 shadow-sm md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type="WANTED" />
          {p.desiredType !== "ANY" && <TypeBadge type={p.desiredType} />}
          <Pill tone={active ? "green" : "gray"}>{p.hidden ? "Hidden by Admin" : p.status === "ACTIVE" ? "Open" : p.status === "FULFILLED" ? "Fulfilled" : p.status === "EXPIRED" ? "Expired" : "Closed"}</Pill>
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{p.title}</h1>
        <p className="mt-3 whitespace-pre-line text-muted-foreground">{p.description}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <Link href={`/members/${p.author.id}`} className="flex items-center gap-2 font-medium text-foreground hover:text-primary"><UserAvatar name={p.author.name} src={p.author.avatarUrl} className="size-7" />{p.author.name}</Link>
          <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{areaLabel(p.area)}</span>
          <span>{categoryLabel(p.category)}</span>
          <span>{ago(p.createdAt)}</span>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {!p.isAuthor && active && <Button className="rounded-full" onClick={() => chat()}><MessageCircle className="size-4" /> I can help — message privately</Button>}
          {p.isAuthor && active && (
            <>
              <ConfirmAction trigger={<Button variant="secondary" className="rounded-full"><CheckCircle2 className="size-4" /> Mark fulfilled</Button>} title="Mark as fulfilled?" description="The post closes, comments are removed and responders are told it's closed." onConfirm={() => post(`/wanted/${p.id}/fulfil`).then(refresh)} success="Glad you found it!" />
              <ConfirmAction trigger={<Button variant="ghost" className="rounded-full text-destructive"><Trash2 className="size-4" /> Delete</Button>} title="Delete this post?" destructive onConfirm={async () => { await del(`/wanted/${p.id}`); router.push("/wanted"); }} />
            </>
          )}
          {me && !p.isAuthor && <ReportDialog targetType="WANTED_POST" targetId={p.id} />}
        </div>
      </motion.div>

      {p.isAuthor && p.responders.length > 0 && (
        <Section title="People who messaged you">
          <div className="space-y-2">
            {p.responders.map((r: any) => (
              <div key={r.conversationId} className="flex items-center gap-3 rounded-xl border p-3">
                <UserAvatar name={r.member.name} src={r.member.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{r.member.name} {r.chosen && <Pill tone="green">Chosen</Pill>}</div>
                  <div className="truncate text-sm text-muted-foreground">{r.lastMessage?.body || "No messages yet"}</div>
                </div>
                <Button asChild size="sm" variant="outline"><Link href={`/chats/${r.conversationId}`}>Open chat</Link></Button>
                {active && (
                  <ConfirmAction trigger={<Button size="sm">Choose</Button>} title={`Choose ${r.member.name}?`} description="Your post will be marked fulfilled and other responders will be told it's closed." onConfirm={() => post(`/wanted/${p.id}/fulfil`, { conversationId: r.conversationId }).then(refresh)} success="Post fulfilled" />
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title={`Comments (${p.comments.length})`}>
        <div className="space-y-4">
          <AnimatePresence initial={false}>
            {p.comments.map((c: any) => (
              <motion.div key={c.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex gap-3">
                <UserAvatar name={c.author.name} src={c.author.avatarUrl} className="size-8" />
                <div className="flex-1 rounded-2xl rounded-tl-sm bg-muted/60 px-4 py-2.5">
                  <div className="flex items-center gap-2 text-sm">
                    <Link href={`/members/${c.author.id}`} className="font-semibold hover:text-primary">{c.author.name}</Link>
                    <span className="text-xs text-muted-foreground">{ago(c.createdAt)}</span>
                    {c.hiddenAt && <Pill tone="red">hidden</Pill>}
                    <div className="ml-auto flex items-center">
                      {p.isAuthor && c.author.id !== me?.id && active && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => chat(c.author.id)}><MessageCircle className="size-3" /> Message</Button>}
                      {me && (c.author.id === me.id || p.isAuthor) && (
                        <Button size="icon" variant="ghost" className="size-7" aria-label="Delete comment" onClick={async () => { try { await del(`/wanted/comments/${c.id}`); refresh(); } catch (e) { toast.error(errorMessage(e)); } }}><Trash2 className="size-3.5" /></Button>
                      )}
                      {me && c.author.id !== me.id && <ReportDialog targetType="COMMENT" targetId={c.id} label="" className="size-7 p-0" />}
                    </div>
                  </div>
                  <p className="mt-0.5 text-sm whitespace-pre-line">{c.body}</p>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {!p.comments.length && <p className="text-sm text-muted-foreground">No comments yet. Be the first to help!</p>}
          {active && me && (
            <form
              className="flex items-end gap-2 pt-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!body.trim()) return;
                setBusy(true);
                try { await post(`/wanted/${p.id}/comments`, { body }); setBody(""); refresh(); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
              }}
            >
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a public comment…" className="min-h-11 flex-1" maxLength={1000} />
              <Button type="submit" size="icon" className="size-11 rounded-full" disabled={busy || !body.trim()} aria-label="Send">{busy ? <Loader2 className="animate-spin" /> : <Send />}</Button>
            </form>
          )}
          {active && !me && <p className="text-sm"><Link href={`/sign-in?next=/wanted/${p.id}`} className="font-medium text-primary underline">Sign in</Link> to comment.</p>}
        </div>
      </Section>
    </div>
  );
}
