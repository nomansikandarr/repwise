import { MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import { MediaImage } from "@/components/media-image";
import { TRANSFORMS } from "@/lib/media";
import { messageClient } from "@/actions/conversations";
import { PageTitle, Panel, StatCard } from "@/components/dashboard-shell";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { coachClients, coachStats } from "@/lib/coach";
import { requireUser } from "@/lib/dal";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage() {
  const user = await requireUser();
  const [clients, stats] = await Promise.all([coachClients(user.id), coachStats(user.id)]);
  const repeat = clients.length ? Math.round((clients.filter((c) => c.programs + c.sessions > 1).length / clients.length) * 100) : 0;
  return (
    <>
      <PageTitle title="Clients" body="Everyone who has bought a program or booked a session with you." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Active clients" value={String(stats.activeClients)} hint="Bought in the last 30 days" />
        <StatCard label="New this month" value={String(stats.newClientsThisMonth)} hint={`${clients.length} clients in total`} />
        <StatCard label="Repeat rate" value={`${repeat}%`} hint="Bought more than once" />
      </div>
      <Panel>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Client</TableHead>
              <TableHead>Since</TableHead>
              <TableHead className="text-right">Programs</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
              <TableHead className="text-right">Total spent</TableHead>
              <TableHead>Last active</TableHead>
              <TableHead className="pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.map((c) => (
              <TableRow key={c.clientId}>
                <TableCell className="pl-5">
                  <div className="flex items-center gap-3">
                    <MediaImage src={c.avatar} transformation={TRANSFORMS.avatar} alt="" width={36} height={36} className="size-9 rounded-full object-cover" />
                    <div>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.city}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{c.since}</TableCell>
                <TableCell className="text-right tabular-nums">{c.programs}</TableCell>
                <TableCell className="text-right tabular-nums">{c.sessions}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatPrice(c.spent)}</TableCell>
                <TableCell className="text-muted-foreground">{c.last}</TableCell>
                <TableCell className="pr-5 text-right">
                  <form action={messageClient} className="inline-block">
                    <input type="hidden" name="clientId" value={c.clientId} />
                    <button type="submit" aria-label={`Message ${c.name}`} className="inline-grid size-8 cursor-pointer place-items-center rounded-md border hover:border-brand">
                      <MessageSquare className="size-3.5" />
                    </button>
                  </form>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
