import { expect, test, type Page } from "@playwright/test";

async function openWeek(page: Page) {
  const googleRequests: string[] = [];
  page.on("request", (r) => {
    if (/google(apis)?\.com$/.test(new URL(r.url()).hostname)) googleRequests.push(r.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("link", { name: "Week", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Week of/, level: 1 })).toBeVisible();
  return googleRequests;
}

const day = (page: Page, name: RegExp) => page.getByRole("group", { name });

test("shows calendar events and shaded Walls with their reasons", async ({ page }) => {
  const googleRequests = await openWeek(page);

  await expect(day(page, /^Tuesday/).getByText("Team planning")).toBeVisible();
  await expect(day(page, /^Thursday/).getByText("Dentist")).toBeVisible();

  await expect(day(page, /^Monday/).locator('[title="Screens off after 5:30pm"]')).toHaveCount(1);
  await expect(day(page, /^Monday/).locator('[title="Work starts at 9:30am"]')).toHaveCount(1);
  await expect(day(page, /^Saturday/).locator('[title="Weekends are for rest"]')).toHaveCount(1);

  await day(page, /^Monday/).locator('[title="Screens off after 5:30pm"]').hover();
  await expect(day(page, /^Monday/).getByText("Screens off after 5:30pm")).toBeVisible();

  expect(googleRequests).toEqual([]);
});

test("moves between weeks and back to this week", async ({ page }) => {
  await openWeek(page);
  const heading = page.getByRole("heading", { level: 1 });
  const thisWeek = await heading.textContent();

  await page.getByRole("link", { name: "Next →" }).click();
  await page.waitForURL(/week=/);
  await expect(heading).not.toHaveText(thisWeek!);
  await page.getByRole("link", { name: "← Previous" }).click();
  await page.getByRole("link", { name: "← Previous" }).click();
  await expect(heading).not.toHaveText(thisWeek!);
  await page.getByRole("link", { name: "This week" }).click();
  await expect(heading).toHaveText(thisWeek!);
});

test("follows my Boundaries", async ({ page }) => {
  await openWeek(page);
  await page.getByRole("link", { name: "Boundaries" }).click();
  await page.getByRole("form", { name: "Boundaries" }).getByRole("button", { name: "Fri" }).click();
  await page.getByRole("button", { name: "Save Boundaries" }).click();
  await expect(page.getByText("Saved.", { exact: false })).toBeVisible();

  await page.getByRole("link", { name: "Week", exact: true }).click();
  await expect(day(page, /^Friday/).locator('[title="Friday is a day off"]')).toHaveCount(1);
});
