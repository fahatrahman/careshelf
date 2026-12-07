"use client";
import { MessageCircle } from "lucide-react";
import { ChatLayout } from "@/features/chat/chat-layout";
import { EmptyState } from "@/components/shared/bits";

export default function ChatsPage() {
  return (
    <ChatLayout>
      <div className="hidden h-full place-items-center md:grid"><EmptyState icon={MessageCircle} title="Pick a conversation" description="Chats start from an item or a wanted post." /></div>
    </ChatLayout>
  );
}
