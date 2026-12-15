import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";

/**
 * To make "doesn't fit" certain whatever day the tests run, every work day gets
 * just 30 plannable minutes and Tasks are padded 3×. Due dates are the Monday
 * two weeks out, so between 6 and 11 work days (3h–5h 30m) come before them.
 */
const dueMonday = DateTime.now().setZone("Australia/Melbourne").startOf("week").plus({ weeks: 2 });
const DUE = dueMonday.toISODate()!;

async function tightDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/boundaries");
  const form = page.getByRole("form", { name: "Buffer and Focus hours" });
  await form.getByLabel("Buffer", { exact: true }).fill("3");
  await form.getByLabel("Focus hours per day").fill("0.5");
  await form.getByLabel("Weekly buffer").fill("0");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("status")).toContainText("Saved");
}

async function fillTask(page: Page, title: string, estimate: string, kind: "hard" | "soft" = "soft") {
  await page.goto("/inbox");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByLabel("Title")).toHaveValue(title);
  await page.getByLabel("Project").selectOption({ label: "Household admin" });
  await page.getByLabel("Why").fill("It matters");
  await page.getByLabel("Estimate").fill(estimate);
  await page.getByLabel("Due date").fill(DUE);
  if (kind === "hard") await page.getByRole("radio", { name: "hard" }).click();
  await page.getByRole("button", { name: "Mark Ready" }).click();
}

const gate = (page: Page) => page.getByRole("region", { name: "Capacity gate" });

test("too much before the due date: drop something to make room", async ({ page }) => {
  await tightDemo(page);
  await fillTask(page, "Renew passport", "1h"); // needs 3h: always fits
  await expect(page.getByText(/^Ready, and it fits\. Needs 3h \(with buffer\)/)).toBeVisible();

  await fillTask(page, "Book car service", "1h"); // another 3h: never fits
  await expect(gate(page)).toContainText(`This doesn't fit before ${dueMonday.toFormat("cccc d LLLL")}.`);
  await expect(gate(page)).toContainText("Needs 3h (with buffer) · Free before due date:");
  await expect(page.getByText("Ready", { exact: true })).toHaveCount(0); // not accepted yet

  await gate(page).getByRole("tab", { name: "Drop something" }).click();
  const drop = gate(page).getByRole("button", { name: "Drop and mark Ready" });
  await expect(drop).toBeDisabled();
  await gate(page).getByLabel(/Renew passport/).check();
  await drop.click();
  await expect(page.getByText("Ready, and the week still fits.")).toBeVisible();

  await page.goto("/plan");
  const admin = page.getByRole("list", { name: "Tasks in Household admin" });
  await expect(admin.getByRole("listitem").filter({ hasText: "Renew passport" })).toContainText("Someday");
  await expect(admin.getByRole("listitem").filter({ hasText: "Book car service" })).toContainText("Ready");
});

test("a soft date can be pushed to the earliest date that fits", async ({ page }) => {
  await tightDemo(page);
  await fillTask(page, "Book car service", "3h"); // needs 9h
  await gate(page).getByRole("tab", { name: "Push the date" }).click();
  await expect(gate(page)).toContainText("The earliest date that fits is");
  const newDate = gate(page).getByLabel("New due date");
  const suggested = await newDate.inputValue();
  expect(suggested > DUE).toBe(true);
  await gate(page).getByRole("button", { name: "Push and mark Ready" }).click();
  await expect(page.getByText("Ready, and the week still fits.")).toBeVisible();
  await expect(page.getByLabel("Due date")).toHaveValue(suggested);
});

test("a hard date can't be pushed; shrink it and send the rest to Someday", async ({ page }) => {
  await tightDemo(page);
  await fillTask(page, "Renew passport", "3h", "hard");
  await gate(page).getByRole("tab", { name: "Push the date" }).click();
  await expect(gate(page)).toContainText("This is a hard date, so it can't move.");

  await gate(page).getByRole("tab", { name: "Shrink it" }).click();
  await expect(gate(page)).toContainText(/Fits if it's .+ or less\./);
  await gate(page).getByLabel("Title for the rest").fill("Renew passport: photos");
  await gate(page).getByRole("button", { name: "Shrink and mark Ready" }).click();
  await expect(page.getByText("Ready, and the week still fits.")).toBeVisible();

  await page.goto("/plan");
  const admin = page.getByRole("list", { name: "Tasks in Household admin" });
  await expect(admin.getByRole("listitem").filter({ hasText: "Renew passport: photos" })).toContainText("Someday");
});
