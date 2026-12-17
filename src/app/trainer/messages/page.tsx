import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/stream/chat-workspace";

export const metadata: Metadata = { title: "Messages" };

type Props = { searchParams: Promise<{ c?: string }> };

export default async function TrainerMessagesPage({ searchParams }: Props) {
  const { c } = await searchParams;
  return (
    <>
      <h1 className="display mb-5 text-3xl">Messages</h1>
      <ChatWorkspace
        initialChannelId={c}
        emptyHint={<p className="max-w-xs text-center text-sm">Pick a conversation. Members message you from your profile, and you can message a client from your Clients page.</p>}
      />
    </>
  );
}
