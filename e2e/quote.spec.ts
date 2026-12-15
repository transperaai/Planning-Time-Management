import { expect, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("quote 10 hours, copy the sentence, and nothing gets scheduled", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("link", { name: "Quote" }).click();

  const form = page.getByRole("form", { name: "Get a quote" });
  await form.getByLabel("Rough estimate").fill("ten-ish");
  await form.getByRole("button", { name: "Get a quote" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Try something like" })).toContainText("Try something like 10 hours");

  await form.getByLabel("Rough estimate").fill("10 hours");
  await form.getByRole("button", { name: "Get a quote" }).click();
  const result = page.getByRole("region", { name: "Quote" });
  await expect(result).toContainText(/Earliest honest date: (Mon|Tue|Wed|Thu|Fri) \d{1,2} [A-Z][a-z]{2}/);
  await expect(result).toContainText(/15h with buffer, about .+ a day free after your current commitments\./);
  await expect(result).toContainText(/I can have that to you by (Monday|Tuesday|Wednesday|Thursday|Friday) \d{1,2} [A-Z][a-z]+\./);

  await result.getByRole("button", { name: "Copy" }).click();
  await expect(result.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^I can have that to you by .+\.$/);

  // A later start date gives a later (or equal) date.
  const first = (await result.locator("p").first().textContent())!;
  await form.getByLabel("Start date").fill("2027-03-01");
  await form.getByRole("button", { name: "Get a quote" }).click();
  await expect(result).not.toContainText(first);
  await expect(result).toContainText(/Earliest honest date: (Thu|Fri) [45] Mar/);

  // Nothing was scheduled or added.
  await page.goto("/week");
  await expect(page.getByRole("heading", { name: /^Week of/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Unschedule/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Inbox/ })).toContainText("7");
});
