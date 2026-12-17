"use client";

import type { StreamChat } from "stream-chat";
import { useStateStore } from "stream-chat-react";
import { cn } from "@/lib/utils";
import { useStreamChat } from "./stream-provider";

/**
 * Live count of unread chat messages for the signed-in user, kept current by
 * the shared chat client. Renders nothing until connected or when zero.
 */
export function UnreadBadge({ active }: { active: boolean }) {
  const { client } = useStreamChat();
  if (!client) return null;
  return <Count client={client} active={active} />;
}

const selectTotal = (s: { totalUnreadCount: number }) => ({ total: s.totalUnreadCount });

function Count({ client, active }: { client: StreamChat; active: boolean }) {
  const { total } = useStateStore(client.globalUnreadCounts, selectTotal);
  if (!total) return null;
  return (
    <span
      aria-label={`${total} unread`}
      className={cn("ml-auto rounded-full px-1.5 text-[10px] font-bold", active ? "bg-black/20" : "bg-brand text-brand-foreground")}
    >
      {total > 99 ? "99+" : total}
    </span>
  );
}
