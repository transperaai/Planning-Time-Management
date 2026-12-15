import { expect, test, type Page } from "@playwright/test";

const HOUR_PX = 44;
const FIRST_HOUR = 8; // demo week runs from wake (8am)

const panel = (page: Page) => page.getByRole("complementary", { name: "Ready to schedule" });
const day = (page: Page, name: RegExp) => page.getByRole("group", { name });
const pretend = (page: Page) => page.getByRole("list", { name: "Scheduled blocks in pretend Google" });

test("changes made in Google come back: a move, a move into a Wall, and a delete", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/week");

  const task = panel(page).getByRole("listitem").filter({ hasText: "List ten warm leads" });
  await task.dragTo(day(page, /^Wednesday/), { targetPosition: { x: 40, y: (10 - FIRST_HOUR) * HOUR_PX + 4 } });
  await expect(day(page, /^Wednesday/).getByLabel("List ten warm leads, 10am–11:30am")).toBeVisible();

  await page.getByText("Pretend you changed it in Google Calendar").click();

  // Moved to another free slot in Google: the block just follows.
  await pretend(page).getByRole("button", { name: "Move List ten warm leads to the next day in Google" }).click();
  await expect(day(page, /^Thursday/).getByLabel("List ten warm leads, 10am–11:30am")).toBeVisible();
  await expect(day(page, /^Wednesday/).getByLabel(/List ten warm leads/)).toHaveCount(0);

  // Moved into a Wall in Google: the app asks why, kindly, and records the answer.
  await pretend(page).getByRole("button", { name: "Move List ten warm leads to 8pm in Google" }).click();
  const question = page.getByRole("form", { name: "Moved into a Wall: List ten warm leads" });
  await expect(question).toContainText("You moved List ten warm leads to Thu");
  await expect(question).toContainText("8pm in Google");
  await question.getByRole("button", { name: "Keep it there" }).click();
  await expect(question.getByRole("alert")).toContainText("Add a short reason");
  await question.getByLabel("Why break this boundary?").fill("Only time the client could do");
  await question.getByRole("button", { name: "Keep it there" }).click();
  await expect(question).toBeHidden();
  await expect(day(page, /^Thursday/).getByLabel("List ten warm leads, 8pm–9:30pm")).toBeVisible();

  // Deleted in Google: back to Ready, with a notice.
  await pretend(page).getByRole("button", { name: "Delete List ten warm leads in Google" }).click();
  const notice = page.getByRole("region", { name: "Changes from Google Calendar" });
  await expect(notice).toContainText("Removed from calendar in Google: List ten warm leads");
  await expect(panel(page)).toContainText("List ten warm leads");
  await expect(day(page, /^Thursday/).getByLabel(/List ten warm leads/)).toHaveCount(0);
  await notice.getByRole("button", { name: /OK, dismiss/ }).click();
  await expect(notice).toBeHidden();
});
