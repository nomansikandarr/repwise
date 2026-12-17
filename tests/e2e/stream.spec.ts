import { config } from "dotenv";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { Pool } from "pg";

/**
 * Stream Chat + Stream Video, end to end, as two real users in two browsers:
 * the seeded member Ali Raza and the seeded coach Hamza Sheikh.
 * Needs NEXT_PUBLIC_STREAM_API_KEY / STREAM_API_SECRET in .env.local and
 * `pnpm stream:setup` run once.
 */
config({ path: ".env.local", quiet: true });

const PASSWORD = "Repwise#2026demo";
const MEMBER = "ali.raza@repwise.test";
const COACH = "hamza.sheikh@repwise.test";
const OUTSIDER = "admin@repwise.test";
const stamp = Date.now().toString(36);

// Fake camera and microphone, granted without a prompt.
test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["camera", "microphone"],
});

async function signIn(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext({ permissions: ["camera", "microphone"] });
  const page = await context.newPage();
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth"));
  return page;
}

/** The main channel's composer (not the thread's). */
const mainComposer = (page: Page) => page.locator(".str-chat__channel .str-chat__message-composer textarea").first();
const threadComposer = (page: Page) => page.locator(".str-chat__thread .str-chat__message-composer textarea").first();
const mainMessage = (page: Page, text: string) =>
  page.locator(".str-chat__channel .str-chat__main-panel-inner, .str-chat__channel").locator(".str-chat__message", { hasText: text }).first();

test.describe.serial("Stream chat and video", () => {
  test("member messages a coach; coach replies in a thread and reacts, live", async ({ browser }) => {
    const member = await signIn(browser, MEMBER);
    const coach = await signIn(browser, COACH);

    // Member starts the conversation from the coach's profile (created on the server).
    await member.goto("/trainers/hamza-sheikh");
    await member.getByRole("button", { name: "Message" }).click();
    await member.waitForURL(/\/app\/messages\?c=/);

    const question = `Salam coach, is two roti fine on rest days? ${stamp}`;
    await mainComposer(member).fill(question);
    await mainComposer(member).press("Enter");
    await expect(mainMessage(member, question)).toBeVisible();

    // Coach opens the inbox: the conversation is listed with the new message.
    await coach.goto("/trainer/messages");
    const preview = coach.getByRole("listbox", { name: "Channel list" }).getByRole("option").filter({ hasText: question });
    await expect(preview).toBeVisible({ timeout: 20_000 });
    // The nav badge shows the unread count, live from Stream.
    await expect(coach.getByRole("link", { name: /Messages \d+ unread/ })).toBeVisible();
    await preview.click();
    const received = mainMessage(coach, question);
    await expect(received).toBeVisible();

    // Coach reacts.
    await received.hover();
    await received.getByRole("button", { name: "Open Reaction Selector" }).click();
    await coach.getByTestId("select-reaction-button").first().click();

    // Coach replies in a thread.
    await received.hover();
    await received.getByRole("button", { name: "Open Thread" }).click();
    const reply = `Yes, two roti with daal is fine. ${stamp}`;
    await threadComposer(coach).fill(reply);
    await threadComposer(coach).press("Enter");
    await expect(coach.locator(".str-chat__thread .str-chat__message", { hasText: reply })).toBeVisible();

    // The member sees the reaction and the reply count without reloading.
    const original = mainMessage(member, question);
    await expect(original.getByTestId("message-reactions-list-item").first()).toBeVisible({ timeout: 20_000 });
    await expect(original.locator(".str-chat__message-replies-count-button, [class*='replies']").first()).toBeVisible();

    await member.context().close();
    await coach.context().close();
  });

  test.describe("video", () => {
    let pool: Pool;
    let bookingId: string;

    test.beforeAll(async () => {
      pool = new Pool({ connectionString: process.env.DATABASE_URL });
      const { rows } = await pool.query<{ trainer_id: string; client_id: string }>(
        `SELECT tp.user_id AS trainer_id, u.id::text AS client_id
           FROM trainer_profiles tp, neon_auth."user" u
          WHERE tp.slug = 'hamza-sheikh' AND u.email = $1`,
        [MEMBER],
      );
      const { trainer_id, client_id } = rows[0];
      // A session that started two minutes ago (odd seconds avoid clashing with real slots).
      const startsAt = new Date(Math.floor(Date.now() / 60_000) * 60_000 - 2 * 60_000 + 17_000);
      const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO bookings (trainer_id, client_id, starts_at, ends_at, status) VALUES ($1, $2, $3, $4, 'confirmed') RETURNING id`,
        [trainer_id, client_id, startsAt, endsAt],
      );
      bookingId = inserted.rows[0].id;
    });

    test.afterAll(async () => {
      if (bookingId) await pool.query(`DELETE FROM bookings WHERE id = $1`, [bookingId]);
      await pool.end();
    });

    test("both people join the booking's call; nobody else can open it", async ({ browser }) => {
      const coach = await signIn(browser, COACH);
      const member = await signIn(browser, MEMBER);

      for (const page of [coach, member]) {
        await page.goto(`/call/${bookingId}`);
        // No camera prompt until the user asks for it.
        await page.getByRole("button", { name: "Set up camera & mic" }).click();
        await page.getByRole("button", { name: "Join now" }).click();
        await expect(page.getByText("Live", { exact: true })).toBeVisible({ timeout: 30_000 });
      }

      await expect(coach.getByTestId("participant-count")).toHaveText("2 in call", { timeout: 30_000 });
      await expect(member.getByTestId("participant-count")).toHaveText("2 in call", { timeout: 30_000 });

      // A signed-in user who isn't part of the booking gets a 404.
      const outsider = await signIn(browser, OUTSIDER);
      await outsider.goto(`/call/${bookingId}`);
      await expect(outsider.getByText("This page is still warming up")).toBeVisible();

      // Leaving goes back to the bookings list; the other person stays.
      await member.locator(".str-video__call-controls").getByRole("button").last().click();
      await member.waitForURL("**/app/bookings");
      await expect(coach.getByTestId("participant-count")).toHaveText("1 in call", { timeout: 30_000 });

      for (const page of [coach, member, outsider]) await page.context().close();
    });
  });
});
