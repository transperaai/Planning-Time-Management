import { expect, test } from "@playwright/test";

test("Insight: where last week's hours went, drill into Projects, planned vs actual, and a month view", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();

  await page.getByRole("link", { name: "Insight" }).click();
  const period = page.getByRole("navigation", { name: "Period" });
  await period.getByRole("link", { name: "Week" }).click();
  await page.waitForURL(/period=week/);
  await period.getByRole("link", { name: "← Previous" }).click();
  await expect(period.getByRole("link", { name: "Next →" })).toBeVisible();

  const areas = page.getByRole("table", { name: "Hours by area" });
  const row = (name: string) => areas.getByRole("row").filter({ hasText: name });
  await expect(row("Get more project work")).toContainText("8h 15m");
  await expect(row("Life admin")).toContainText("4h 40m");
  await expect(row("Play")).toContainText("3h");
  await expect(row("Time with Jesus")).toContainText("1h 30m");
  await expect(row("Other calendar time")).toContainText("6h 15m");

  await expect(areas.getByRole("row", { name: "Set up a client pipeline, in Get more project work" })).toContainText("4h 55m");
  await expect(areas.getByRole("row", { name: "Refresh my website, in Get more project work" })).toContainText("3h 20m");

  const pva = page.getByRole("table", { name: "Planned vs actual hours" }).getByRole("row").filter({ hasText: "Get more project work" });
  await expect(pva).toContainText("Planned 7h 30m");
  await expect(pva).toContainText("Actual 8h 15m");
  await expect(page.getByRole("list", { name: "Minimums by week" })).toContainText("Play: minimum met.");

  await period.getByRole("link", { name: "Month" }).click();
  await page.waitForURL(/period=month/);
  await period.getByRole("link", { name: "← Previous" }).click();
  await expect(period.getByRole("link", { name: "Next →" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Minimums by week" })).toContainText("weeks out of");
});
