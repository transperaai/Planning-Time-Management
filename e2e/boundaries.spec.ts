import { expect, test, type Page } from "@playwright/test";

async function openBoundaries(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("link", { name: "Boundaries" }).click();
  await expect(page.getByRole("heading", { name: "Boundaries", level: 1 })).toBeVisible();
}

const form = (page: Page) => page.getByRole("form", { name: "Boundaries" });
const field = (page: Page, label: string) => form(page).getByLabel(label);
const preview = (page: Page) => page.getByRole("figure", { name: "Week preview" });

test("prefilled with my real day, and the preview shades evenings and weekend", async ({ page }) => {
  await openBoundaries(page);
  await expect(field(page, "Wake up")).toHaveValue("08:00");
  await expect(field(page, "Work starts")).toHaveValue("09:30");
  await expect(field(page, "Work ends")).toHaveValue("17:30");
  await expect(field(page, "Screens off")).toHaveValue("17:30");
  await expect(field(page, "Bedtime")).toHaveValue("22:45");
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri"]) {
    await expect(form(page).getByRole("button", { name: day })).toHaveAttribute("aria-pressed", "true");
  }
  await expect(form(page).getByRole("button", { name: "Sat" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Time zone: Australia/Melbourne")).toBeVisible();

  const monday = preview(page).getByLabel("Mon");
  await expect(monday.locator('[title="Screens off after 5:30pm"]')).toHaveCount(1);
  await expect(preview(page).getByLabel("Sat").locator('[title="Weekends are for rest"]')).toHaveCount(1);
});

test("an impossible day is refused in plain words", async ({ page }) => {
  await openBoundaries(page);
  await field(page, "Work ends").fill("23:00");
  await expect(form(page).getByRole("alert")).toContainText("Work has to end before bedtime.");
  await expect(form(page).getByRole("button", { name: "Save Boundaries" })).toBeDisabled();
});

test("edit times and work days, see the preview change, and keep it after reload", async ({ page }) => {
  await openBoundaries(page);
  await field(page, "Screens off").fill("18:00");
  await form(page).getByRole("button", { name: "Fri" }).click();

  await expect(preview(page).getByLabel("Mon").locator('[title="Screens off after 6pm"]')).toHaveCount(1);
  await expect(preview(page).getByLabel("Fri").locator('[title="Friday is a day off"]')).toHaveCount(1);

  await form(page).getByRole("button", { name: "Save Boundaries" }).click();
  await expect(page.getByText("Saved. Your week now follows these Boundaries.")).toBeVisible();

  await page.reload();
  await expect(field(page, "Screens off")).toHaveValue("18:00");
  await expect(form(page).getByRole("button", { name: "Fri" })).toHaveAttribute("aria-pressed", "false");
});
