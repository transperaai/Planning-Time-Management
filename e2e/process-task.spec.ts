import { expect, test, type Page } from "@playwright/test";

async function openFromInbox(page: Page, title: string) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/inbox");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByLabel("Title")).toHaveValue(title);
}

const steps = (page: Page) => page.getByRole("region", { name: "Steps" }).getByRole("listitem");

test("turn an Inbox item into a Ready Task", async ({ page }) => {
  await openFromInbox(page, "Email Sarah about the workshop");
  await expect(page.getByText("Inbox", { exact: true }).last()).toBeVisible(); // status badge

  for (const label of ["Project", "Estimate", "Why"]) await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Due date")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Hard or soft" })).toBeVisible();

  await page.getByLabel("Project").selectOption({ label: "Set up a client pipeline" });
  await page.getByLabel("Why").fill("She's my warmest lead");

  for (const text of ["Find her email", "Draft the email", "Send it"]) {
    await page.getByLabel("New step").fill(text);
    await page.getByLabel("New step").press("Enter");
  }
  await page.getByRole("button", { name: "Move up: Send it" }).click();
  await expect(steps(page).nth(1)).toContainText("Send it");
  await page.getByRole("button", { name: "Move down: Send it" }).click();
  await page.getByLabel("Done: Find her email").check();
  await page.getByRole("button", { name: "Remove: Draft the email" }).click();
  await expect(steps(page)).toHaveCount(2);

  await page.getByLabel("Estimate").fill("45m");
  await page.getByLabel("Due date").fill("2027-06-30");
  await page.getByRole("radio", { name: "hard" }).click();
  await page.getByRole("button", { name: "Mark Ready" }).click();
  await expect(page.getByText(/^Ready, and it fits. Needs 1h 10m \(with buffer\) · Free before due date: /)).toBeVisible();

  await page.reload();
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Done: Find her email")).toBeChecked();
  await expect(steps(page).nth(1)).toContainText("Send it");
  await expect(page.getByLabel("Due date")).toHaveValue("2027-06-30");
  await expect(page.getByRole("radio", { name: "hard" })).toHaveAttribute("aria-checked", "true");

  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: "Email Sarah about the workshop" })).toHaveCount(0);
  await page.goto("/plan");
  const tasks = page.getByRole("list", { name: "Tasks in Set up a client pipeline" });
  await expect(tasks.getByRole("listitem").filter({ hasText: "Email Sarah about the workshop" })).toContainText("Ready");
});

test("Mark Ready needs a Project and an Estimate, and nudges for a Why", async ({ page }) => {
  await openFromInbox(page, "Renew passport");
  const markReady = page.getByRole("button", { name: "Mark Ready" });
  await expect(markReady).toBeDisabled();
  await expect(page.getByText("To mark Ready: pick a project and add an estimate.")).toBeVisible();

  await page.getByLabel("Project").selectOption({ label: "Household admin" });
  await page.getByLabel("Estimate").fill("30m");
  await markReady.click();
  await expect(page.getByText("Why are you doing this?")).toBeVisible();
  await page.getByRole("button", { name: "Mark Ready without a Why" }).click();
  await expect(page.getByText("Ready. It can go on your calendar now.")).toBeVisible();
});

test("a 12-hour Task must be split first", async ({ page }) => {
  await openFromInbox(page, "Build my website");
  await page.getByLabel("Project").selectOption({ label: "Refresh my website" });
  await page.getByLabel("Estimate").fill("12h");
  await expect(page.getByRole("button", { name: "Mark Ready" })).toBeDisabled();
  await expect(page.getByText("Split this into Tasks of 3 hours or less.")).toBeVisible();

  await page.getByRole("button", { name: "Split", exact: true }).click();
  const split = page.getByRole("region", { name: "Split into Tasks" });
  await split.getByLabel("Part 1 title").fill("Pick a template");
  await split.getByLabel("Part 2 title").fill("Write the pages");
  await split.getByLabel("Part 3 title").fill("Add photos");
  await split.getByLabel("Part 4 title").fill("Go live");
  await split.getByRole("button", { name: "Split into 4 Tasks" }).click();
  await expect(page.getByText("Split into 4 Tasks. The others are waiting in your Inbox.")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Pick a template");
  await expect(page.getByLabel("Estimate")).toHaveValue("3h");
  await expect(page.getByRole("button", { name: "Mark Ready" })).toBeEnabled();

  await page.goto("/plan");
  const tasks = page.getByRole("list", { name: "Tasks in Refresh my website" });
  for (const title of ["Pick a template", "Write the pages", "Add photos", "Go live"]) {
    await expect(tasks).toContainText(title);
  }
});

test("send to Someday, or delete, from the same screen", async ({ page }) => {
  await openFromInbox(page, "Look into a standing desk");
  await page.getByRole("button", { name: "Someday" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByRole("link", { name: "Look into a standing desk" })).toHaveCount(0);

  await page.getByRole("link", { name: "Idea: podcast with Tom?" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Idea: podcast with Tom?");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByRole("link", { name: "Idea: podcast with Tom?" })).toHaveCount(0);
});
