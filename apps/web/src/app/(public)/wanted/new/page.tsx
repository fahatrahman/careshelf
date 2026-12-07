"use client";
import { useRouter } from "next/navigation";
import { WantedForm } from "@/features/wanted/wanted-form";
import { RequireAuth } from "@/providers/auth";
import { PageHeader } from "@/components/shared/bits";

export default function NewWantedPage() {
  const router = useRouter();
  return (
    <RequireAuth>
      <div className="mx-auto max-w-2xl px-4 py-8">
        <PageHeader eyebrow="Wanted" title="Ask the community" description="Describe what you need. Members can comment publicly or message you privately." />
        <WantedForm onSaved={(id) => router.push(`/wanted/${id}`)} />
      </div>
    </RequireAuth>
  );
}
