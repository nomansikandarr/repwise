"use client";

import { MessageSquare } from "lucide-react";
import Link from "next/link";
import type { StreamChat } from "stream-chat";
import { useStateStore } from "stream-chat-react";
import { useStreamChat } from "./stream-provider";

/** A small live summary of the inbox for dashboard overviews. */
export function InboxSummary({ href }: { href: string }) {
  const { client, status } = useStreamChat();
  return (
    <div className="flex items-center gap-4 p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground">
        <MessageSquare className="size-4" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        {client ? (
          <Counts client={client} />
        ) : (
          <p className="text-muted-foreground">{status === "unavailable" ? "Messages are unavailable right now." : "Connecting…"}</p>
        )}
      </div>
      <Link href={href} className="eyebrow inline-flex h-9 shrink-0 items-center rounded-sm border px-3 text-[11px] hover:border-brand">
        Open inbox
      </Link>
    </div>
  );
}

const select = (s: { totalUnreadCount: number; unreadChannelsCount: number }) => ({
  messages: s.totalUnreadCount,
  chats: s.unreadChannelsCount,
});

function Counts({ client }: { client: StreamChat }) {
  const { messages, chats } = useStateStore(client.globalUnreadCounts, select);
  if (!messages) return <p className="text-muted-foreground">You&apos;re all caught up.</p>;
  return (
    <p>
      <span className="font-semibold">
        {messages} unread message{messages === 1 ? "" : "s"}
      </span>
      <span className="text-muted-foreground">
        {" "}
        in {chats} conversation{chats === 1 ? "" : "s"}
      </span>
    </p>
  );
}
