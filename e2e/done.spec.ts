import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 44;
const FIRST_HOUR = 8;
const day = (page: Page, name: RegExp) => page.getByRole("group", { name });

test("tick a Task done, say how long it really took, and see Est vs Actual", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/week");
  await page.getByRole("link", { name: "Next →" }).click();
  await page.waitForURL(/week=/);

  const task = page.getByRole("complementary", { name: "Ready to schedule" }).getByRole("listitem").filter({ hasText: "List ten warm leads" });
  await task.dragTo(day(page, /^Wednesday/), { targetPosition: { x: 40, y: (10 - FIRST_HOUR) * HOUR_PX + 4 } });
  const block = day(page, /^Wednesday/).getByLabel("List ten warm leads, 10am–11:30am");
  await expect(block).toBeVisible();

  await block.hover();
  await block.getByRole("button", { name: "Mark List ten warm leads done" }).click();
  const ask = page.getByRole("dialog", { name: "How long did it actually take?" });
  await expect(ask.getByLabel("Actual time")).toHaveValue("1h"); // the Estimate, without Buffer
  await ask.getByLabel("Actual time").fill("1h40");
  await ask.getByRole("button", { name: "Done" }).click();
  await expect(ask).toBeHidden();

  const done = day(page, /^Wednesday/).getByLabel("List ten warm leads, 10am–11:30am, done");
  await expect(done).toContainText("Est 1h · Actual 1h 40m");

  await page.goto("/plan");
  const list = page.getByRole("list", { name: "Tasks in Set up a client pipeline" });
  await expect(list.getByRole("listitem").filter({ hasText: "List ten warm leads" })).toContainText("Est 1h · Actual 1h 40m");
  await list.getByRole("link", { name: "List ten warm leads" }).click();
  await expect(page.getByLabel("Estimate and actual time")).toHaveText("Est 1h · Actual 1h 40m");

  await page.getByRole("button", { name: "Not done yet" }).click();
  await expect(page.getByText("Scheduled", { exact: true })).toBeVisible();
});

test("from the Task page, mark done and skip the actual", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/plan");
  await page.getByRole("link", { name: "Fix invoice template" }).click();
  await page.getByRole("button", { name: "Mark done" }).click();
  await page.getByRole("dialog", { name: "How long did it actually take?" }).getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("Done. Logged for your weekly review.")).toBeVisible();
  await expect(page.getByText("Done", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add actual time" })).toBeVisible();
});
