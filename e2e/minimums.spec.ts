import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 44;
const FIRST_HOUR = 8; // demo week runs from wake (8am)

const day = (page: Page, name: RegExp) => page.getByRole("group", { name });
const palette = (page: Page) => page.getByRole("complementary", { name: "Protect time" });
const meter = (page: Page) => page.getByRole("region", { name: "Weekly minimums" });

async function drop(page: Page, source: ReturnType<Page["locator"]>, dayName: RegExp, hour: number) {
  await source.dragTo(day(page, dayName), { targetPosition: { x: 40, y: (hour - FIRST_HOUR) * HOUR_PX + 4 } });
}

test("place Play and Time with Jesus; the meter fills; they're Walls for work and hard to give up", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  // Next week, so every day is still ahead whatever day this runs.
  await page.goto("/week");
  await page.getByRole("link", { name: "Next →" }).click();
  await page.waitForURL(/week=/);
  await expect(meter(page)).toContainText("Play 0h / 3h");
  await expect(meter(page)).toContainText("Time with Jesus 0h / 1h 30m");

  const play = palette(page).getByRole("listitem").filter({ hasText: "Play" });
  const faith = palette(page).getByRole("listitem").filter({ hasText: "Time with Jesus" });
  await drop(page, play, /^Saturday/, 14);
  await expect(day(page, /^Saturday/).getByLabel("Play, 2pm–3:30pm")).toBeVisible();
  await drop(page, play, /^Wednesday/, 19);
  await expect(day(page, /^Wednesday/).getByLabel("Play, 7pm–8:30pm")).toBeVisible();
  await drop(page, faith, /^Tuesday/, 8);
  await expect(day(page, /^Tuesday/).getByLabel("Time with Jesus, 8am–8:45am")).toBeVisible();
  await drop(page, faith, /^Sunday/, 8);
  await expect(day(page, /^Sunday/).getByLabel("Time with Jesus, 8am–8:45am")).toBeVisible();
  await expect(meter(page)).toContainText("Play 3h / 3h");
  await expect(meter(page)).toContainText("Time with Jesus 1h 30m / 1h 30m");
  await expect(meter(page)).toHaveAttribute("data-met", "true");

  // Move within the week: free.
  await drop(page, day(page, /^Wednesday/).getByLabel("Play, 7pm–8:30pm"), /^Thursday/, 18);
  await expect(day(page, /^Thursday/).getByLabel("Play, 6pm–7:30pm")).toBeVisible();

  // A Play block in work hours is a Wall for Tasks.
  await drop(page, play, /^Friday/, 14);
  await expect(day(page, /^Friday/).getByLabel("Play, 2pm–3:30pm")).toBeVisible();
  const task = page.getByRole("complementary", { name: "Ready to schedule" }).getByRole("listitem").filter({ hasText: "Fix invoice template" });
  await drop(page, task, /^Friday/, 14);
  await expect(page.getByRole("dialog", { name: "Can't place this" })).toContainText("Can't place this: play time is protected.");
  await page.getByRole("button", { name: "Find another time" }).click();

  // Giving one up needs a reason.
  const block = day(page, /^Thursday/).getByLabel("Play, 6pm–7:30pm");
  await block.hover();
  await block.getByRole("button", { name: /^Give up Play/ }).click();
  const ask = page.getByRole("dialog", { name: "Give up Play?" });
  await expect(ask.getByRole("button", { name: "Give it up" })).toBeDisabled();
  await ask.getByRole("button", { name: "Keep it" }).click();
  await expect(ask).toBeHidden();
  await expect(block).toBeVisible();

  await block.hover();
  await block.getByRole("button", { name: /^Give up Play/ }).click();
  await ask.getByLabel("Why give this up?").fill("Deadline, just this once");
  await ask.getByRole("button", { name: "Give it up" }).click();
  await expect(block).toBeHidden();
  await expect(meter(page)).toContainText("Play 3h / 3h"); // the Friday one still counts
});

test("minimums can be set within the agreed ranges", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/boundaries");
  const form = page.getByRole("form", { name: "Weekly minimums" });
  await form.getByLabel("Play hours a week").fill("5");
  await expect(form.getByRole("alert")).toContainText("Play needs to be between 3h and 4h a week.");
  await form.getByLabel("Play hours a week").fill("4");
  await form.getByLabel("Time with Jesus hours a week").fill("2");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("status")).toContainText("Saved");
  await page.goto("/week");
  await expect(meter(page)).toContainText("Play 0h / 4h");
  await expect(meter(page)).toContainText("Time with Jesus 0h / 2h");
});
