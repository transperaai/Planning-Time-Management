import { expect, test } from "@playwright/test";

async function startDemo(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Or try demo mode, no account needed" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Demo mode" })).toBeVisible();
}

test("the side panel lists every page and marks the one I'm on", async ({ page }) => {
  await startDemo(page);
  const sidebar = page.getByRole("complementary", { name: "Main" });
  for (const name of ["Home", "Week", "Plan", "Review", "Insight", "Ritual", "Quote", "Someday", "Boundaries"]) {
    await expect(sidebar.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(sidebar.getByRole("link", { name: /Inbox/ })).toBeVisible();

  await sidebar.getByRole("link", { name: "Insight", exact: true }).click();
  await expect(page).toHaveURL(/\/insight/);
  await expect(sidebar.getByRole("link", { name: "Insight", exact: true })).toHaveAttribute("aria-current", "page");

  await sidebar.getByRole("button", { name: /Capture/ }).click();
  await expect(page.getByRole("dialog", { name: "Capture to Inbox" })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the side panel opens from the menu button and closes after choosing a page", async ({ page }) => {
    await startDemo(page);
    const sidebar = page.getByRole("complementary", { name: "Main" });
    await expect(sidebar).toBeHidden();

    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(sidebar).toBeVisible();
    await sidebar.getByRole("link", { name: "Plan", exact: true }).click();
    await expect(page).toHaveURL(/\/plan/);
    await expect(sidebar).toBeHidden();
  });
});
