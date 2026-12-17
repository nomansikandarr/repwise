"use client";

import type { SealedLiveQuery } from "@neon/realtime/client";
import { createContext, use } from "react";
import { MediaImage } from "@/components/media-image";
import { TRANSFORMS } from "@/lib/media";
import { RealtimeRoot, useLive } from "@/components/realtime";
import { formatShortDate, formatTime } from "@/lib/format";
import type { SaleRow } from "@/lib/realtime";
import { cn, formatPrice } from "@/lib/utils";

const PLACEHOLDER = "/images/coach-placeholder.svg";

type Live = { rows: readonly SaleRow[]; status: string };
const LiveSalesContext = createContext<Live>({ rows: [], status: "connecting" });

type Props = {
  url: string;
  sealedQuery: SealedLiveQuery<SaleRow>;
  initialData: SaleRow[];
  userId: string;
  monthStart: string;
  children: React.ReactNode;
};

/** One subscription for the whole overview; the stat cards and the feed read it from context. */
export function LiveSales({ url, ...props }: Props) {
  return (
    <RealtimeRoot url={url}>
      <Subscription {...props} />
    </RealtimeRoot>
  );
}

function Subscription({ sealedQuery, initialData, userId, monthStart, children }: Omit<Props, "url">) {
  // The renewal route answers 401 for any user other than the one the page was loaded for.
  const live = useLive(sealedQuery, initialData, "/api/live/sales", { userId, monthStart });
  return <LiveSalesContext value={live}>{children}</LiveSalesContext>;
}

/** Net earned this month (paid orders, after the platform fee). Every row carries the same total. */
export function LiveMonthNet() {
  return <>{formatPrice(use(LiveSalesContext).rows[0]?.monthNet ?? 0)}</>;
}

export function LiveMonthSales() {
  const n = use(LiveSalesContext).rows[0]?.monthSales ?? 0;
  return (
    <>
      {n} sale{n === 1 ? "" : "s"} this month · updates live
    </>
  );
}

export function LiveStatus() {
  const live = use(LiveSalesContext).status === "live";
  return (
    <span className="eyebrow flex items-center gap-1.5 text-[10px] text-muted-foreground" data-testid="live-status">
      <span className="relative flex size-2">
        {live && <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-75" />}
        <span className={cn("relative inline-flex size-2 rounded-full", live ? "bg-brand" : "bg-muted-foreground")} />
      </span>
      {live ? "Live" : "Connecting…"}
    </span>
  );
}

export function LiveFeed() {
  const { rows } = use(LiveSalesContext);
  if (!rows.length) {
    return <p className="p-8 text-center text-sm text-muted-foreground">Sales show up here the moment they happen.</p>;
  }

  return (
    <ul className="divide-y" data-testid="live-feed">
      {rows.map((sale, i) => {
        const refunded = sale.status === "refunded";
        return (
          // A new sale lands on top and animates in; keys keep older rows still.
          <li
            key={sale.id}
            className={cn(
              "flex items-center gap-3 p-4 sm:px-5",
              i === 0 && "animate-in fade-in slide-in-from-top-2 bg-brand/5 duration-700",
            )}
          >
            <MediaImage src={sale.clientAvatar ?? PLACEHOLDER} transformation={TRANSFORMS.avatar} alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate">
                <span className="font-semibold">{sale.clientName}</span>{" "}
                <span className="text-muted-foreground">
                  {sale.type === "program" ? `bought ${sale.programTitle ?? "a program"}` : "booked a 1:1 session"}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {formatShortDate(sale.createdAt)}, {formatTime(sale.createdAt)}
              </p>
            </div>
            <span className={cn("text-sm font-semibold tabular-nums", refunded ? "text-muted-foreground line-through" : "text-lime")}>
              +{formatPrice(sale.trainerNet)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
