import { expect, test, type Page } from "@playwright/test";

async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
}

const inboxItems = (page: Page) => page.getByRole("list", { name: "Inbox items" }).getByRole("listitem");

test("capture from any page with the shortcut, then see it at the top of the Inbox", async ({ page }) => {
  await startDemo(page);

  await page.keyboard.press("n");
  const box = page.getByRole("dialog", { name: "Capture to Inbox" });
  const title = box.getByRole("textbox", { name: "Title" });
  await title.fill("Email Sarah about the workshop");
  await title.press("Enter");
  await expect(box.getByText("Saved “Email Sarah about the workshop” to your Inbox.")).toBeVisible();
  await expect(title).toHaveValue("");

  // The box stays open, ready for the next one
  await title.fill("Call the accountant");
  await title.press("Enter");
  await expect(title).toHaveValue("");
  await title.press("Escape");
  await expect(box).toBeHidden();

  await page.getByRole("link", { name: /Inbox/ }).click();
  await expect(page.getByText("7 items waiting")).toBeVisible(); // 5 seeded + 2 captured
  await expect(inboxItems(page).first()).toContainText("Call the accountant");
  await expect(inboxItems(page).nth(1)).toContainText("Email Sarah about the workshop");
});

test("only a title is asked for, and a blank one isn't saved", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: /Capture/ }).first().click();
  const box = page.getByRole("dialog", { name: "Capture to Inbox" });
  await expect(box.getByRole("textbox")).toHaveCount(1);
  await box.getByRole("textbox").fill("   ");
  await box.getByRole("textbox").press("Enter");
  await box.getByRole("textbox").press("Escape");
  await page.goto("/inbox");
  await expect(page.getByText("5 items waiting")).toBeVisible();
});

test("delete an Inbox item", async ({ page }) => {
  await startDemo(page);
  await page.goto("/inbox");
  await expect(inboxItems(page)).toHaveCount(5);
  await page.getByRole("button", { name: "Delete Renew passport" }).click();
  await expect(inboxItems(page)).toHaveCount(4);
  await page.reload();
  await expect(page.getByText("4 items waiting")).toBeVisible();
  await expect(page.getByText("Renew passport")).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("tap the capture button and save an idea", async ({ page }) => {
    await startDemo(page);
    await page.goto("/inbox");
    await page.getByRole("button", { name: "Capture", exact: true }).tap();
    const title = page.getByRole("dialog", { name: "Capture to Inbox" }).getByRole("textbox");
    await title.fill("Buy milk");
    await title.press("Enter");
    await expect(title).toHaveValue("");
    await page.getByRole("button", { name: "Done" }).tap();
    await expect(inboxItems(page).first()).toContainText("Buy milk");
  });
});

test("the Inbox is private: signed out, it sends you to sign in", async ({ page }) => {
  await page.goto("/inbox");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});
