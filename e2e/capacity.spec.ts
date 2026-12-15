import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 44;
const FIRST_HOUR = 8; // demo week runs from wake (8am)

async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
}

const panel = (page: Page) => page.getByRole("complementary", { name: "Ready to schedule" });
const hours = (page: Page) => page.getByRole("region", { name: "Hours left" });

test("Tasks are booked with the Buffer, and hours left go down honestly", async ({ page }) => {
  await startDemo(page);
  await page.goto("/week");
  // Next week in the demo: 5 Focus hours × 5 days, no day loses more than 3h to meetings,
  // so 25h, less 2h 30m held back.
  await expect(hours(page)).toContainText("Next week: 22h 30m left");
  await expect(panel(page).getByRole("listitem").filter({ hasText: "List ten warm leads" })).toContainText("1h (1h 30m with buffer)");

  await page.getByRole("link", { name: "Next →" }).click();
  await page.waitForURL(/week=/);
  await expect(page).toHaveURL(/week=/);
  const task = panel(page).getByRole("listitem").filter({ hasText: "List ten warm leads" });
  await task.dragTo(page.getByRole("group", { name: /^Wednesday/ }), { targetPosition: { x: 40, y: (10 - FIRST_HOUR) * HOUR_PX + 4 } });
  await expect(page.getByRole("group", { name: /^Wednesday/ }).getByLabel("List ten warm leads, 10am–11:30am")).toBeVisible();
  await expect(hours(page)).toContainText("Next week: 21h left");
});

test("change the Buffer, Focus hours and weekly buffer", async ({ page }) => {
  await startDemo(page);
  await page.goto("/boundaries");
  const form = page.getByRole("form", { name: "Buffer and Focus hours" });
  await form.getByLabel("Buffer", { exact: true }).fill("4");
  await expect(form.getByRole("alert")).toContainText("between 1.0× and 3.0×");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();

  await form.getByLabel("Buffer", { exact: true }).fill("2");
  await expect(form).toContainText("A 2h Task is booked as 4h.");
  await form.getByLabel("Focus hours per day").fill("4");
  await form.getByLabel("Weekly buffer").fill("0");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("status")).toContainText("Saved");

  await page.goto("/week");
  await expect(hours(page)).toContainText("Next week: 20h left");
  await expect(panel(page).getByRole("listitem").filter({ hasText: "Fix invoice template" })).toContainText("30m (1h with buffer)");
});
