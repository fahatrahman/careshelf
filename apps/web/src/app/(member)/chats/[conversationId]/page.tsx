"use client";
import { useParams } from "next/navigation";
import { ChatLayout } from "@/features/chat/chat-layout";
import { Conversation } from "@/features/chat/conversation";

export default function ConversationPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  return <ChatLayout activeId={conversationId}><Conversation id={conversationId} /></ChatLayout>;
}
