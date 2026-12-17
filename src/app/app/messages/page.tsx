import type { Metadata } from "next";
import { ChatWorkspace, FindCoachHint } from "@/components/stream/chat-workspace";

export const metadata: Metadata = { title: "Messages" };

type Props = { searchParams: Promise<{ c?: string }> };

export default async function MessagesPage({ searchParams }: Props) {
  const { c } = await searchParams;
  return (
    <>
      <h1 className="display mb-5 text-3xl">Messages</h1>
      <ChatWorkspace initialChannelId={c} emptyHint={<FindCoachHint />} />
    </>
  );
}
