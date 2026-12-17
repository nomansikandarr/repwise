"use client";

import { StreamVideoClient } from "@stream-io/video-react-sdk";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StreamChat } from "stream-chat";
import { useCreateChatClient } from "stream-chat-react";

/**
 * One Stream Chat client and one Stream Video client for the whole browser
 * session, mounted once at the app root (never per page, room or call).
 *
 * Lazy: nothing connects until a page asks for chat or video, so public pages
 * never touch Stream. The first request fetches the signed-in user's identity
 * and a short-lived token from /api/stream/token (minted server-side with the
 * secret, after the app's own Neon Auth session check). Both clients renew
 * tokens through the same route.
 *
 * Signing out does a full page load (see UserMenu), which drops both clients,
 * so a second user never inherits the first user's connection.
 */

type StreamUser = { id: string; name: string; image?: string };
type Session = { apiKey: string; user: StreamUser };
type Status = "idle" | "loading" | "ready" | "unavailable";

type StreamContextValue = {
  status: Status;
  user: StreamUser | null;
  chat: StreamChat | null;
  video: StreamVideoClient | null;
  requestChat: () => void;
  requestVideo: () => void;
};

const StreamContext = createContext<StreamContextValue | null>(null);

type TokenResponse = { apiKey: string; token: string; user: StreamUser };

async function fetchToken(): Promise<TokenResponse> {
  const res = await fetch("/api/stream/token", { method: "POST", cache: "no-store" });
  if (!res.ok) throw new Error(`Stream token request failed (${res.status})`);
  return (await res.json()) as TokenResponse;
}

/** Retries a few times: the SDKs don't retry a failing token endpoint themselves. */
async function tokenWithRetry(): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return (await fetchToken()).token;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  throw lastError;
}

export function StreamProvider({ children }: { children: React.ReactNode }) {
  const [wantChat, setWantChat] = useState(false);
  const [wantVideo, setWantVideo] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [chat, setChat] = useState<StreamChat | null>(null);
  const [video, setVideo] = useState<StreamVideoClient | null>(null);

  // Identity: fetched once per page load, on the first request for chat or video.
  const identityRequested = useRef(false);
  const loadIdentity = useCallback(() => {
    if (identityRequested.current) return;
    identityRequested.current = true;
    setStatus("loading");
    fetchToken()
      .then(({ apiKey, user }) => {
        setSession({ apiKey, user });
        setStatus("ready");
      })
      .catch(() => setStatus("unavailable"));
  }, []);

  const requestChat = useCallback(() => {
    setWantChat(true);
    loadIdentity();
  }, [loadIdentity]);
  const requestVideo = useCallback(() => {
    setWantVideo(true);
    loadIdentity();
  }, [loadIdentity]);

  // Video: getOrCreateInstance in an effect at the shell, disconnect on cleanup.
  // The tokenProvider is defined inside the effect so its identity can't recreate the client.
  useEffect(() => {
    if (!wantVideo || !session) return;
    const tokenProvider = () => tokenWithRetry();
    const client = StreamVideoClient.getOrCreateInstance({
      apiKey: session.apiKey,
      user: session.user,
      tokenProvider,
    });
    // Stream's documented pattern (advanced/integration-best-practices): create in an
    // effect, expose through state, disconnect in cleanup.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVideo(client);
    return () => {
      client.disconnectUser().catch(console.error);
      setVideo(null);
    };
  }, [wantVideo, session]);

  const value = useMemo<StreamContextValue>(
    () => ({ status, user: session?.user ?? null, chat, video, requestChat, requestVideo }),
    [status, session, chat, video, requestChat, requestVideo],
  );

  return (
    <StreamContext value={value}>
      {wantChat && session && <ChatConnection session={session} onClient={setChat} />}
      {children}
    </StreamContext>
  );
}

/** Mounts the chat client with the SDK's Strict-Mode-safe hook and hands it up. */
function ChatConnection({ session, onClient }: { session: Session; onClient: (c: StreamChat | null) => void }) {
  // Stable for the life of the session, so the hook never reconnects on re-render.
  const userData = useMemo(() => session.user, [session]);
  const client = useCreateChatClient({
    apiKey: session.apiKey,
    tokenOrProvider: tokenWithRetry,
    userData,
  });
  useEffect(() => {
    onClient(client);
    return () => onClient(null);
  }, [client, onClient]);
  return null;
}

function useStreamContext() {
  const ctx = use(StreamContext);
  if (!ctx) throw new Error("useStream* must be used inside <StreamProvider>");
  return ctx;
}

/** Connects chat (once per session) and returns the client when ready. */
export function useStreamChat() {
  const { chat, status, user, requestChat } = useStreamContext();
  useEffect(() => requestChat(), [requestChat]);
  return { client: chat, status, user };
}

/** Connects video (once per session) and returns the client when ready. */
export function useStreamVideo() {
  const { video, status, user, requestVideo } = useStreamContext();
  useEffect(() => requestVideo(), [requestVideo]);
  return { client: video, status, user };
}
