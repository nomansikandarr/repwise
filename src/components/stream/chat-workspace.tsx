"use client";

import { ArrowLeft, Loader2, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";
import { ChannelPaginator, type ChannelFilters, type SortParamRequest, type StreamChat } from "stream-chat";
import {
  Chat,
  ChannelHeader,
  ChannelNavigation,
  ChannelPlaceholder,
  MessageComposer,
  MessageList,
  ThreadHeader,
  ThreadList,
  useWorkspaceNavigation,
  WithComponents,
} from "stream-chat-react";
import { ChannelSlot, ChatView, ThreadSlot } from "stream-chat-react/slot-layout";
import type { LayoutDescriptor } from "stream-chat-react/slot-layout";
import "stream-chat-react/dist/css/index.css";
import "./stream-theme.css";
import { useStreamChat } from "@/components/stream/stream-provider";

/**
 * The messages inbox (Stream Chat React v15): conversation list, the open
 * conversation, and threads, with replies and reactions from the prebuilt
 * components. Conversations are created server-side (src/lib/stream.ts); this
 * page only lists and opens the ones the user is a member of.
 */

// The "channels" view: the open conversation plus a thread beside it.
// The "threads" view: every thread the user is in. Declared outside the
// component so ChatView gets the same array on every render.
const layouts: LayoutDescriptor[] = [
  { id: "channels", slots: ["channel", "thread"] },
  { id: "threads", slots: ["thread"] },
];

const sort: SortParamRequest[] = [{ direction: -1, field: "last_message_at" }];

// Users may only talk in conversations the app created for them, so the
// search box (which can start a chat with any user) is removed.
const NoSearch = () => null;
const overrides = { Search: NoSearch };

export function ChatWorkspace({ initialChannelId, emptyHint }: { initialChannelId?: string; emptyHint: React.ReactNode }) {
  const { client, status } = useStreamChat();
  const { resolvedTheme } = useTheme();

  if (status === "unavailable") {
    return <Notice>Messaging is unavailable right now. Please refresh the page.</Notice>;
  }
  if (!client) {
    return (
      <Notice>
        <Loader2 className="size-5 animate-spin" /> Connecting to messages…
      </Notice>
    );
  }

  return (
    <Chat client={client} theme={resolvedTheme === "light" ? "messaging light" : "str-chat__theme-dark"}>
      <WithComponents overrides={overrides}>
        <Inbox client={client} initialChannelId={initialChannelId} emptyHint={emptyHint} />
      </WithComponents>
    </Chat>
  );
}

function Inbox({ client, initialChannelId, emptyHint }: { client: StreamChat; initialChannelId?: string; emptyHint: React.ReactNode }) {
  const userId = client.userId!;
  const filters = useMemo<ChannelFilters>(() => ({ members: { $in: [userId] }, type: "messaging" }), [userId]);

  // The paginator lives above ChatView, so switching views doesn't reload the list.
  useEffect(() => {
    const paginator = new ChannelPaginator({ client, filters, id: "repwise-inbox", sort });
    client.channelManager.insertPaginator({ paginator });
    return () => {
      client.channelManager.removePaginator(paginator);
    };
  }, [client, filters]);

  const views = useMemo(
    () => ({
      channels: <ChannelsView client={client} initialChannelId={initialChannelId} emptyHint={emptyHint} />,
      threads: <ThreadsView />,
    }),
    [client, initialChannelId, emptyHint],
  );

  return (
    <div className="rw-chat">
      <ChatView layouts={layouts} views={views} />
    </div>
  );
}

function ChannelsView({ client, initialChannelId, emptyHint }: { client: StreamChat; initialChannelId?: string; emptyHint: React.ReactNode }) {
  const { openChannels } = useWorkspaceNavigation();
  const hasOpen = openChannels.length > 0;
  return (
    <>
      <OpenFromLink client={client} channelId={initialChannelId} />
      <ChatView.Selector />
      <div className={hasOpen ? "rw-chat__list rw-chat__list--behind" : "rw-chat__list"}>
        <ChannelNavigation />
      </div>
      <ChannelSlot
        slot="channel"
        fallback={
          <ChannelPlaceholder>
            <div className="rw-chat__empty">
              <MessageSquare className="size-8 opacity-60" strokeWidth={1.5} />
              {emptyHint}
            </div>
          </ChannelPlaceholder>
        }
      >
        <ChannelHeader StartContent={BackToList} />
        <MessageList />
        <MessageComposer />
      </ChannelSlot>
      <ThreadPanel />
    </>
  );
}

function ThreadsView() {
  return (
    <>
      <ChatView.Selector />
      <ThreadList />
      <ThreadPanel />
    </>
  );
}

function ThreadPanel() {
  return (
    <ThreadSlot slot="thread">
      <ThreadHeader />
      <MessageList />
      <MessageComposer focus />
    </ThreadSlot>
  );
}

/** Phones only (CSS hides it on wide screens): closes the conversation to show the list. */
function BackToList() {
  const { openChannels, closeChannel } = useWorkspaceNavigation();
  const cid = openChannels[0]?.cid;
  return (
    <button type="button" className="rw-chat__back" aria-label="Back to conversations" onClick={() => cid && closeChannel(cid)}>
      <ArrowLeft className="size-5" />
    </button>
  );
}

/**
 * Opens the conversation named in the link (?c=<id>), e.g. after "Message"
 * on a coach's profile. Watches it first: v15's Channel doesn't watch.
 * Only acts while nothing is open, so it never fights the user's own clicks.
 */
function OpenFromLink({ client, channelId }: { client: StreamChat; channelId?: string }) {
  const { openChannel, openChannels } = useWorkspaceNavigation();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!channelId || done || openChannels.length > 0) return;
    let cancelled = false;
    client
      .channel("messaging", channelId)
      .watch()
      .then((channel) => {
        if (cancelled) return;
        client.channelManager.ingestChannel(channel);
        openChannel(channel);
        setDone(true);
      })
      .catch((error) => {
        console.error("Could not open the conversation", error);
        if (!cancelled) setDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client, channelId, done, openChannel, openChannels.length]);

  return null;
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[calc(100svh-13rem)] min-h-[420px] items-center justify-center gap-2 rounded-lg border bg-card text-sm text-muted-foreground lg:h-[calc(100svh-11rem)]">
      {children}
    </div>
  );
}

export function FindCoachHint() {
  return (
    <p className="max-w-xs text-center text-sm">
      Pick a conversation, or{" "}
      <Link href="/trainers" className="font-medium underline underline-offset-4">
        find a coach
      </Link>{" "}
      and press <strong>Message</strong> on their profile.
    </p>
  );
}
