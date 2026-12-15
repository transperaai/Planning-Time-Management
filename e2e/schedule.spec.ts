import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 44;
const FIRST_HOUR = 8; // demo week runs from wake (8am)

async function openWeek(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/week");
  await expect(page.getByRole("heading", { name: /^Week of/, level: 1 })).toBeVisible();
}

const panel = (page: Page) => page.getByRole("complementary", { name: "Ready to schedule" });
const day = (page: Page, name: RegExp) => page.getByRole("group", { name });

async function dragTo(page: Page, source: ReturnType<Page["locator"]>, dayName: RegExp, hour: number) {
  await source.dragTo(day(page, dayName), { targetPosition: { x: 40, y: (hour - FIRST_HOUR) * HOUR_PX + 4 } });
}

test("drag a Ready Task onto Thursday 2pm", async ({ page }) => {
  await openWeek(page);
  const task = panel(page).getByRole("listitem").filter({ hasText: "List ten warm leads" });
  await dragTo(page, task, /^Thursday/, 14);

  const block = day(page, /^Thursday/).getByLabel("List ten warm leads, 2pm–3:30pm");
  await expect(block).toBeVisible();
  await expect(panel(page)).not.toContainText("List ten warm leads");

  await page.goto("/plan");
  await expect(page.getByRole("list", { name: "Tasks in Set up a client pipeline" })).toContainText("Scheduled");
});

test("dropping into Thursday 6pm is refused with the boundary, and Override needs a reason", async ({ page }) => {
  await openWeek(page);
  const task = panel(page).getByRole("listitem").filter({ hasText: "Fix invoice template" });
  await dragTo(page, task, /^Thursday/, 18);

  const dialog = page.getByRole("dialog", { name: "Can't place this" });
  await expect(dialog).toContainText("Can't place this: screens off after 5:30pm.");
  await dialog.getByRole("button", { name: "Find another time" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel(page)).toContainText("Fix invoice template");

  await dragTo(page, task, /^Thursday/, 18);
  await dialog.getByRole("button", { name: "Override" }).click();
  const placeAnyway = dialog.getByRole("button", { name: "Place it anyway" });
  await expect(placeAnyway).toBeDisabled();
  await dialog.getByLabel("Why break this boundary?").fill("Client deadline moved up");
  await placeAnyway.click();
  await expect(dialog).toBeHidden();
  await expect(day(page, /^Thursday/).getByLabel("Fix invoice template, 6pm–6:45pm")).toBeVisible();
});

test("a weekend drop is refused too", async ({ page }) => {
  await openWeek(page);
  await dragTo(page, panel(page).getByRole("listitem").first(), /^Saturday/, 10);
  await expect(page.getByRole("dialog", { name: "Can't place this" })).toContainText("weekends are for rest");
});

test("move a scheduled Task, then unschedule it back to Ready", async ({ page }) => {
  await openWeek(page);
  await dragTo(page, panel(page).getByRole("listitem").filter({ hasText: "Draft new homepage copy" }), /^Wednesday/, 10);
  const block = day(page, /^Wednesday/).getByLabel("Draft new homepage copy, 10am–1pm");
  await expect(block).toBeVisible();

  await dragTo(page, block, /^Friday/, 13);
  await expect(day(page, /^Friday/).getByLabel("Draft new homepage copy, 1pm–4pm")).toBeVisible();
  await expect(day(page, /^Wednesday/).getByLabel(/Draft new homepage copy/)).toHaveCount(0);

  await page.reload();
  const moved = day(page, /^Friday/).getByLabel("Draft new homepage copy, 1pm–4pm");
  await moved.hover();
  await moved.getByRole("button", { name: "Unschedule Draft new homepage copy" }).click();
  await expect(day(page, /^Friday/).getByLabel(/Draft new homepage copy/)).toHaveCount(0);
  await expect(panel(page)).toContainText("Draft new homepage copy");
});
