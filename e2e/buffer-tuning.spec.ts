import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
}

test("a month of actuals suggests a new Buffer; accepting it pads new bookings", async ({ page }) => {
  await demo(page);
  await page.getByRole("link", { name: "Review" }).click();
  const card = page.getByRole("region", { name: "Buffer suggestion" });
  await expect(card).toContainText("Your Tasks take 1.7× your estimates. Change Buffer from 1.5× to 1.7×?");
  await card.getByRole("button", { name: "Change Buffer" }).click();
  await expect(page.getByText("Buffer updated. New bookings and Quotes use it from now on.")).toBeVisible();

  await page.goto("/boundaries");
  await expect(page.getByLabel("Buffer", { exact: true })).toHaveValue("1.7");
  await expect(page.getByRole("region", { name: "Buffer suggestion" })).toHaveCount(0);
  await page.goto("/week");
  await expect(page.getByRole("complementary", { name: "Ready to schedule" })).toContainText("1h (1h 45m with buffer)");
});

test("Not now hides the suggestion and keeps the Buffer", async ({ page }) => {
  await demo(page);
  await page.goto("/boundaries");
  const card = page.getByRole("region", { name: "Buffer suggestion" });
  await card.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByText("Okay, keeping your Buffer.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Buffer", { exact: true })).toHaveValue("1.5");
  await expect(card).toHaveCount(0);
});
