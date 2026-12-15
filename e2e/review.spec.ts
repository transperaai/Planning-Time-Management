import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";

const HOUR_PX = 44;
const FIRST_HOUR = 8;
const day = (page: Page, name: RegExp) => page.getByRole("group", { name });
const panel = (page: Page) => page.getByRole("complementary", { name: "Ready to schedule" });
async function dragTo(page: Page, title: string, dayName: RegExp, hour: number) {
  await panel(page)
    .getByRole("listitem")
    .filter({ hasText: title })
    .dragTo(day(page, dayName), { targetPosition: { x: 40, y: (hour - FIRST_HOUR) * HOUR_PX + 4 } });
}

test("Friday look-back: estimates vs actuals, a weekend Override in your own words, and minimums", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/week");
  await page.getByRole("link", { name: "Next →" }).click();
  await page.waitForURL(/week=/);

  // Tick one Task done: estimated 1h, took 1h 36m.
  await dragTo(page, "List ten warm leads", /^Wednesday/, 10);
  const block = day(page, /^Wednesday/).getByLabel("List ten warm leads, 10am–11:30am");
  await block.hover();
  await block.getByRole("button", { name: "Mark List ten warm leads done" }).click();
  const ask = page.getByRole("dialog", { name: "How long did it actually take?" });
  await ask.getByLabel("Actual time").fill("1h36");
  await ask.getByRole("button", { name: "Done" }).click();
  await expect(ask).toBeHidden();

  // Work on Saturday, with a reason.
  await dragTo(page, "Fix invoice template", /^Saturday/, 10);
  const wall = page.getByRole("dialog", { name: "Can't place this" });
  await wall.getByRole("button", { name: "Override" }).click();
  await wall.getByLabel("Why break this boundary?").fill("client panic");
  await wall.getByRole("button", { name: "Place it anyway" }).click();
  await expect(wall).toBeHidden();

  // The Task was ticked done today, so it shows in this week's review.
  await page.getByRole("link", { name: "Review" }).click();
  await expect(page.getByRole("heading", { name: "This week", level: 1 })).toBeVisible();
  await expect(page.getByText("You took 1.6× your estimates.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "List ten warm leads" })).toContainText("+36m");

  // The Override is on next week's Saturday.
  const nextMonday = DateTime.now().setZone("Australia/Melbourne").startOf("week").plus({ weeks: 1 }).toISODate();
  await page.goto(`/review?week=${nextMonday}`);
  const override = page.getByRole("list", { name: "Overrides this week" }).getByRole("listitem");
  await expect(override).toHaveCount(1);
  await expect(override).toContainText("Fix invoice template");
  await expect(override).toContainText("Resourcing signal");
  await expect(override).toContainText("“client panic”");
  await expect(page.getByRole("list", { name: "Weekly minimums" })).toContainText("Play: 0h of 3h");

  await page.getByRole("link", { name: "← Previous" }).click();
  await expect(page.getByRole("heading", { name: "This week", level: 1 })).toBeVisible();
});
