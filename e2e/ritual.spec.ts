import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 44;
const FIRST_HOUR = 8;
const day = (page: Page, name: RegExp) => page.getByRole("group", { name });
async function drop(page: Page, source: ReturnType<Page["locator"]>, dayName: RegExp, hour: number) {
  await source.dragTo(day(page, dayName), { targetPosition: { x: 40, y: (hour - FIRST_HOUR) * HOUR_PX + 4 } });
}

test("the Friday Ritual: Inbox to zero, look back, protect Play and Faith, plan next week", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();

  await page.getByRole("link", { name: "Ritual" }).click();
  await expect(page.getByText("You'll get a nudge every Friday at 4:30pm")).toBeVisible();
  await page.getByRole("button", { name: "Start Ritual" }).click();

  // 1. Inbox, one at a time, oldest first. Continue waits for zero.
  const item = page.getByRole("region", { name: "Inbox item" });
  const next = page.getByRole("button", { name: "Continue →" });
  await expect(item).toContainText("Build my website");
  await expect(item).toContainText("7 to go");
  await expect(next).toBeDisabled();
  await expect(page.getByText("7 things left in the Inbox.")).toBeVisible();

  await item.getByRole("button", { name: "Someday" }).click();
  await expect(item).toContainText("Book car service");
  await item.getByRole("link", { name: "Make it a Task" }).click();
  await page.getByRole("link", { name: "← Back to the Ritual" }).click();
  await expect(item).toContainText("Book car service"); // still waiting: progress kept
  for (let left = 6; left > 0; left--) {
    await expect(item).toContainText(left === 1 ? "Last one" : `${left} to go`);
    await item.getByRole("button", { name: "Delete" }).click();
  }
  await expect(page.getByText("Inbox zero.")).toBeVisible();
  await expect(next).toBeEnabled();
  await next.click();

  // 2. Look back.
  await expect(page.getByRole("heading", { name: "Look back" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Estimates vs actuals" })).toBeVisible();
  await next.click();

  // 3. Play and Faith first. No Ready Tasks here.
  await expect(page.getByRole("heading", { name: "Protect Play and Faith" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Ready to schedule" })).toHaveCount(0);
  await expect(next).toBeDisabled();
  await expect(page.getByText("Place next week's Play and Time with Jesus first.")).toBeVisible();
  const palette = page.getByRole("complementary", { name: "Protect time" });
  const play = palette.getByRole("listitem").filter({ hasText: "Play" });
  const faith = palette.getByRole("listitem").filter({ hasText: "Time with Jesus" });
  await drop(page, play, /^Saturday/, 14);
  await expect(day(page, /^Saturday/).getByLabel("Play, 2pm–3:30pm")).toBeVisible();
  await drop(page, play, /^Sunday/, 14);
  await expect(day(page, /^Sunday/).getByLabel("Play, 2pm–3:30pm")).toBeVisible();
  await drop(page, faith, /^Tuesday/, 8);
  await expect(day(page, /^Tuesday/).getByLabel("Time with Jesus, 8am–8:45am")).toBeVisible();
  await drop(page, faith, /^Thursday/, 8);
  await expect(day(page, /^Thursday/).getByLabel("Time with Jesus, 8am–8:45am")).toBeVisible();
  await expect(page.getByRole("region", { name: "Weekly minimums" })).toHaveAttribute("data-met", "true");
  await next.click();

  // 4. Plan next week with hours left in view.
  await expect(page.getByRole("heading", { name: "Plan next week" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Hours left" })).toBeVisible();
  const ready = page.getByRole("complementary", { name: "Ready to schedule" });
  await drop(page, ready.getByRole("listitem").filter({ hasText: "List ten warm leads" }), /^Monday/, 10);
  await expect(day(page, /^Monday/).getByLabel("List ten warm leads, 10am–11:30am")).toBeVisible();
  await page.getByRole("button", { name: "Finish the Ritual" }).click();

  const summary = page.getByRole("region", { name: "Ritual summary" });
  await expect(summary).toContainText("Next week is planned. Close the laptop.");
  await expect(summary).toContainText("1 Task booked (1h 30m) on Monday.");
  await expect(summary).toContainText("Play: 3h protected ✓");
  await expect(summary).toContainText("It's on your Planned calendar.");
});
