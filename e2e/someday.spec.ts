import { expect, test, type Page } from "@playwright/test";

async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/plan");
}

async function newOutcome(page: Page, title: string) {
  await page.getByRole("button", { name: "+ New Outcome" }).click();
  const form = page.getByRole("form", { name: "New Outcome" });
  await form.getByLabel("Title").fill(title);
  await form.getByRole("button", { name: "Add Outcome" }).click();
}

const ask = (page: Page) => page.getByRole("dialog", { name: "Which Outcome moves to Someday?" });

test("a 4th Outcome asks which one steps aside; parking the new one instead", async ({ page }) => {
  await startDemo(page);
  await expect(page.getByText("3 of 3 active Outcomes.")).toBeVisible();
  await newOutcome(page, "Start a podcast");

  await expect(ask(page)).toContainText("You have 3 active Outcomes. Which one moves to Someday?");
  await ask(page).getByLabel("Get more project work").check();
  await expect(ask(page)).toContainText("Its 2 Projects go too, and nothing comes off your calendar.");
  await ask(page).getByLabel(/put “Start a podcast” on Someday instead/).check();
  await ask(page).getByRole("button", { name: "Put it on Someday" }).click();
  await expect(ask(page)).toBeHidden();
  await expect(page.getByRole("region", { name: "Start a podcast" })).toHaveCount(0);

  await page.getByRole("link", { name: "Someday" }).click();
  await expect(page.getByRole("list", { name: "Outcomes on Someday" })).toContainText("Start a podcast");

  // Bringing it back is subject to the cap too.
  await page.getByRole("button", { name: "Bring back Start a podcast" }).click();
  await ask(page).getByLabel("Look after my health").check();
  await ask(page).getByRole("button", { name: "Move to Someday" }).click();
  await expect(page.getByRole("status").filter({ hasText: "is active again" })).toContainText("“Start a podcast” is active again.");
  await expect(page.getByRole("list", { name: "Outcomes on Someday" })).toContainText("Look after my health");
  await expect(page.getByRole("list", { name: "Outcomes on Someday" })).toContainText("With Run a 10k");
});

test("park an Outcome with its Projects, then a Project and a Task, and bring them back", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Send Grow closer to Jesus to Someday" }).click();
  const confirm = page.getByRole("dialog", { name: "Move Grow closer to Jesus to Someday?" });
  await expect(confirm).toContainText("Its 1 Project goes too");
  await confirm.getByRole("button", { name: "Move to Someday" }).click();
  await expect(page.getByRole("region", { name: "Grow closer to Jesus" })).toHaveCount(0);
  await expect(page.getByText("2 of 3 active Outcomes.")).toBeVisible();

  await page.getByRole("button", { name: "Send Do my tax return to Someday" }).click();
  await page.getByRole("dialog", { name: "Move Do my tax return to Someday?" }).getByRole("button", { name: "Move to Someday" }).click();
  await expect(page.getByRole("region", { name: "Life admin" })).not.toContainText("Do my tax return");

  await page.goto("/inbox");
  await page.getByRole("link", { name: "Book car service" }).click();
  await page.getByRole("button", { name: "Someday", exact: true }).click();
  await expect(page).toHaveURL(/\/inbox$/);

  await page.goto("/someday");
  await expect(page.getByRole("list", { name: "Projects on Someday" })).toContainText("Do my tax return");
  await expect(page.getByRole("list", { name: "Tasks on Someday" })).toContainText("Book car service");

  await page.getByRole("button", { name: "Bring back Do my tax return" }).click();
  await expect(page.getByRole("status").filter({ hasText: "back on your Plan" })).toBeVisible();
  await page.getByRole("button", { name: "Bring back Book car service" }).click();
  await expect(page.getByRole("status").filter({ hasText: "back in your Inbox" })).toBeVisible();
  await page.getByRole("button", { name: "Bring back Grow closer to Jesus" }).click();
  await expect(page.getByRole("status").filter({ hasText: "is active again" })).toBeVisible();
  await expect(page.getByText("Nothing parked.")).toBeVisible();

  await page.goto("/plan");
  await expect(page.getByRole("region", { name: "Grow closer to Jesus" })).toContainText("Morning reading plan");
});

test("the limit can be changed", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Change the limit" }).click();
  const form = page.getByRole("form", { name: "Active Outcome limit" });
  await form.getByLabel("Active Outcome limit").fill("4");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("3 of 4 active Outcomes.")).toBeVisible();
  await newOutcome(page, "Start a podcast");
  await expect(page.getByRole("region", { name: "Start a podcast" })).toBeVisible();
});
