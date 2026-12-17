"use client";

import "@stream-io/video-react-sdk/dist/css/styles.css";
import "./stream-theme.css";

import {
  type Call,
  CallControls,
  CallingState,
  DefaultVideoPlaceholder,
  DeviceSettings,
  SpeakerLayout,
  StreamCall,
  type StreamVideoParticipant,
  StreamTheme,
  StreamVideo,
  ToggleAudioPreviewButton,
  ToggleVideoPreviewButton,
  useCall,
  useCallStateHooks,
  useConnectedUser,
  usePersistedDevicePreferences,
  VideoPreview,
} from "@stream-io/video-react-sdk";
import { Loader2, RotateCcw, Video, VolumeX, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Component, type ReactNode, useEffect, useState } from "react";
import { openSessionCall } from "@/actions/calls";
import { useStreamVideo } from "./stream-provider";

type Props = {
  bookingId: string;
  /** Shown in the header, e.g. "1:1 session with Hamza Sheikh · 7:30 PM". */
  title: string;
  /** The other person in the session. */
  otherName: string;
  /** Where "leave" and "back" go: the member's or coach's bookings. */
  exitHref: string;
};

/**
 * The 1:1 session room, on Stream Video. The call is created on the server
 * (actions/calls.ts) for the booking's two people only (call type
 * `repwise_session`: only members may join). This screen only joins it.
 *
 * Flow: a short intro, then (on click, so the browser asks for camera and mic
 * only when the user chooses to) a lobby with a live preview and device
 * controls, then the call.
 */
export function CallRoom(props: Props) {
  const { client, status } = useStreamVideo();
  const [call, setCall] = useState<Call>();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string>();

  // A fresh call instance per attempt: one that has left can't be joined again.
  // Runs on a click, so the browser asks for camera and mic only then.
  const open = async () => {
    if (!client) return;
    setOpening(true);
    setError(undefined);
    setCall(undefined);
    const result = await openSessionCall(props.bookingId).catch(() => null);
    setOpening(false);
    if (!result) return setError("We couldn't reach Repwise. Check your connection and try again.");
    if (!result.ok) return setError(result.message);
    setCall(client.call(result.callType, result.callId));
  };

  useEffect(() => {
    if (!call) return;
    // Loads the call's settings and members, and turns on the devices the call type defaults to.
    call.get().catch(() => {
      setError("We couldn't open this session. Check your connection and try again.");
      setCall(undefined);
    });
    return () => {
      call.leave().catch(() => {});
    };
  }, [call]);

  const header = <Header title={props.title} />;

  if (status === "unavailable") {
    return (
      <Frame header={header}>
        <Notice title="Video is unavailable right now" body="Please refresh the page in a moment." exitHref={props.exitHref} />
      </Frame>
    );
  }
  if (!client) {
    return (
      <Frame header={header}>
        <Spinner label="Connecting…" />
      </Frame>
    );
  }
  if (error) {
    return (
      <Frame header={header}>
        <Notice title="Couldn't open the session" body={error} exitHref={props.exitHref} onRetry={open} />
      </Frame>
    );
  }
  if (!call) {
    return (
      <Frame header={header}>
        <Intro otherName={props.otherName} onStart={open} busy={opening} />
      </Frame>
    );
  }

  return (
    <StreamVideo client={client}>
      <StreamCall call={call}>
        <Frame header={<Header title={props.title} live />}>
          <CallErrorBoundary exitHref={props.exitHref}>
            <CallStage {...props} onRejoin={open} />
          </CallErrorBoundary>
        </Frame>
      </StreamCall>
    </StreamVideo>
  );
}

/** The page chrome, styled like the rest of Repwise; StreamTheme scopes the SDK's styles. */
function Frame({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className="rw-call flex h-svh flex-col bg-black text-white">
      <StreamTheme className="flex min-h-0 flex-1 flex-col">
        {header}
        {children}
      </StreamTheme>
    </div>
  );
}

/** `live` = rendered inside StreamCall, so it can show the call's state. */
function Header({ title, live }: { title: string; live?: boolean }) {
  return (
    <header className="flex items-center gap-3 px-4 py-3 sm:px-6">
      {live ? <StatusBadge /> : <Badge>Lobby</Badge>}
      <p className="min-w-0 flex-1 truncate text-sm font-medium">{title}</p>
      {live && <ParticipantCount />}
    </header>
  );
}

/* ---------------------------------------------------------------- stages */

function CallStage({ exitHref, otherName, onRejoin }: Props & { onRejoin: () => void }) {
  const call = useCall();
  const router = useRouter();
  const { useCallCallingState, useCallEndedAt } = useCallStateHooks();
  const callingState = useCallCallingState();
  const endedAt = useCallEndedAt();
  usePersistedDevicePreferences();

  // A kick or a block also sets endedAt locally, so track those first.
  const [removedAs, setRemovedAs] = useState<"kicked" | "blocked">();
  useEffect(() => {
    if (!call) return;
    const offKicked = call.on("call.kicked_user", (event) => {
      if (event.user.id === call.currentUserId) setRemovedAs("kicked");
    });
    const offBlocked = call.on("call.blocked_user", (event) => {
      if (event.user.id === call.currentUserId) setRemovedAs("blocked");
    });
    return () => {
      offKicked();
      offBlocked();
    };
  }, [call]);

  switch (callingState) {
    case CallingState.UNKNOWN:
    case CallingState.IDLE:
      if (endedAt) return <Notice title="This session has ended" body="The call was closed." exitHref={exitHref} />;
      return <Lobby otherName={otherName} />;
    case CallingState.RINGING:
    case CallingState.JOINING:
      return <Spinner label="Joining…" />;
    case CallingState.JOINED:
      return <InCall onLeave={() => router.push(exitHref)} />;
    case CallingState.RECONNECTING:
    case CallingState.MIGRATING:
      return <Spinner label="Reconnecting…" />;
    case CallingState.OFFLINE:
      return (
        <Notice
          icon={<WifiOff className="size-6" />}
          title="You're offline"
          body="We'll reconnect you automatically as soon as your internet is back."
          exitHref={exitHref}
        />
      );
    case CallingState.RECONNECTING_FAILED:
      return <Notice title="Connection lost" body="We couldn't reconnect you to the session." exitHref={exitHref} onRetry={onRejoin} />;
    case CallingState.LEFT:
      if (removedAs === "blocked") return <Notice title="You can't rejoin this session" body="You were removed from this call." exitHref={exitHref} />;
      if (removedAs === "kicked") return <Notice title="You were removed from the call" body="You can rejoin if this was a mistake." exitHref={exitHref} onRetry={onRejoin} />;
      if (endedAt) return <Notice title="This session has ended" body="Thanks for training with Repwise." exitHref={exitHref} />;
      return <Notice title="You left the session" body="You can rejoin while the session is still on." exitHref={exitHref} onRetry={onRejoin} />;
    default: {
      const unhandled: never = callingState;
      throw new Error(`Unknown calling state: ${unhandled}`);
    }
  }
}

function Intro({ otherName, onStart, busy }: { otherName: string; onStart: () => void; busy: boolean }) {
  return (
    <main className="grid flex-1 place-items-center px-4 pb-10">
      <div className="max-w-md text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand text-brand-foreground">
          <Video className="size-7" />
        </span>
        <h1 className="display mt-6 text-3xl">Your session with {otherName}</h1>
        <p className="mt-3 text-white/70">
          Next, your browser will ask to use your camera and microphone. You can check how you look and sound before you join.
        </p>
        <button
          type="button"
          onClick={onStart}
          disabled={busy}
          className="eyebrow mt-8 inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm bg-brand px-6 text-brand-foreground hover:bg-brand/85 disabled:opacity-60"
        >
          {busy && <Loader2 className="size-4 animate-spin" />} Set up camera &amp; mic
        </button>
      </div>
    </main>
  );
}

function Lobby({ otherName }: { otherName: string }) {
  const call = useCall();
  const { useCameraState, useMicrophoneState, useCallSession } = useCallStateHooks();
  const camera = useCameraState();
  const mic = useMicrophoneState();
  const session = useCallSession();
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string>();

  const othersHere = (session?.participants ?? []).filter((p) => p.user.id !== call?.currentUserId);
  const blocked =
    (!camera.hasBrowserPermission && !camera.isPromptingPermission) || (!mic.hasBrowserPermission && !mic.isPromptingPermission);

  async function join() {
    if (!call) return;
    setJoining(true);
    setJoinError(undefined);
    try {
      await call.join();
    } catch {
      setJoinError("Couldn't join the session. Please try again.");
      setJoining(false);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-6 px-4 pb-8 sm:px-6 lg:grid-cols-[1.5fr_1fr] lg:items-center">
      <div className="rw-call__preview aspect-video overflow-hidden rounded-lg bg-neutral-900">
        <VideoPreview DisabledVideoPreview={SelfPlaceholder} />
      </div>
      <div>
        <p className="eyebrow text-[11px] text-white/60">Ready to join?</p>
        <h1 className="display mt-2 text-2xl sm:text-3xl">Session with {otherName}</h1>
        <p className="mt-2 text-sm text-white/70">
          {othersHere.length ? `${othersHere.map((p) => p.user.name || "Someone").join(", ")} is already here.` : `${otherName} hasn't joined yet.`}
        </p>

        <div className="mt-6 flex items-center gap-2">
          <ToggleAudioPreviewButton />
          <ToggleVideoPreviewButton />
          <DeviceSettings />
        </div>

        {blocked && (
          <p role="alert" className="mt-4 rounded-md bg-white/10 p-3 text-sm text-white/80">
            Camera or microphone access is blocked. Allow it from the icon in your browser&apos;s address bar, then reload.
          </p>
        )}
        {joinError && (
          <p role="alert" className="mt-4 text-sm text-red-400">
            {joinError}
          </p>
        )}

        <button
          type="button"
          onClick={join}
          disabled={joining}
          className="eyebrow mt-6 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-brand px-6 text-brand-foreground hover:bg-brand/85 disabled:opacity-60 sm:w-auto"
        >
          {joining && <Loader2 className="size-4 animate-spin" />} Join now
        </button>
      </div>
    </main>
  );
}

function SelfPlaceholder() {
  const user = useConnectedUser();
  if (!user) return null;
  return <DefaultVideoPlaceholder participant={{ image: user.image, name: user.name } as StreamVideoParticipant} />;
}

function InCall({ onLeave }: { onLeave: () => void }) {
  return (
    <main className="rw-call__stage flex min-h-0 flex-1 flex-col px-2 sm:px-6">
      <AudioBlockedBanner />
      <div className="min-h-0 flex-1">
        <SpeakerLayout participantsBarPosition="bottom" />
      </div>
      <div className="py-4">
        <CallControls onLeave={onLeave} />
      </div>
    </main>
  );
}

/** Browsers can block call audio until the user interacts with the page. */
function AudioBlockedBanner() {
  const call = useCall();
  const { useIsAutoplayBlocked } = useCallStateHooks();
  if (!useIsAutoplayBlocked()) return null;
  return (
    <button
      type="button"
      onClick={() => call?.resumeAudio()}
      className="mx-auto mb-3 flex cursor-pointer items-center gap-2 rounded-sm bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground"
    >
      <VolumeX className="size-4" /> Your browser muted the call. Tap to hear it.
    </button>
  );
}

/* ---------------------------------------------------------------- bits */

function StatusBadge() {
  const { useCallCallingState } = useCallStateHooks();
  const live = useCallCallingState() === CallingState.JOINED;
  return live ? (
    <Badge live>
      <span className="size-1.5 animate-pulse rounded-full bg-white" /> Live
    </Badge>
  ) : (
    <Badge>Lobby</Badge>
  );
}

function Badge({ children, live }: { children: ReactNode; live?: boolean }) {
  return (
    <span
      className={`flex items-center gap-2 rounded-sm px-2 py-1 text-[10px] font-bold tracking-widest uppercase ${live ? "bg-red-600" : "bg-white/15"}`}
    >
      {children}
    </span>
  );
}

function ParticipantCount() {
  const { useParticipantCount } = useCallStateHooks();
  const count = useParticipantCount();
  if (!count) return null;
  return (
    <span className="text-sm tabular-nums text-white/70" data-testid="participant-count">
      {count} in call
    </span>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <main className="grid flex-1 place-items-center">
      <p className="flex items-center gap-2 text-sm text-white/70">
        <Loader2 className="size-5 animate-spin" /> {label}
      </p>
    </main>
  );
}

function Notice({
  title,
  body,
  exitHref,
  onRetry,
  icon,
}: {
  title: string;
  body: string;
  exitHref: string;
  onRetry?: () => void;
  icon?: ReactNode;
}) {
  return (
    <main className="grid flex-1 place-items-center px-4 pb-10">
      <div className="max-w-md text-center">
        {icon && <span className="mx-auto mb-5 grid size-14 place-items-center rounded-full bg-white/10">{icon}</span>}
        <h1 className="display text-2xl sm:text-3xl">{title}</h1>
        <p className="mt-3 text-white/70">{body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="eyebrow inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm bg-brand px-6 text-brand-foreground hover:bg-brand/85"
            >
              <RotateCcw className="size-4" /> Rejoin
            </button>
          )}
          <Link href={exitHref} className="eyebrow inline-flex h-11 items-center rounded-sm border border-white/40 px-6 hover:border-white">
            Back to sessions
          </Link>
        </div>
      </div>
    </main>
  );
}

/** Keeps a rendering error in the call UI from blanking the whole page. */
class CallErrorBoundary extends Component<{ exitHref: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return <Notice title="Something went wrong" body="Please reload the page to rejoin the session." exitHref={this.props.exitHref} />;
    }
    return this.props.children;
  }
}
