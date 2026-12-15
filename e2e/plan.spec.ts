import { expect, test, type Page } from "@playwright/test";

async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("link", { name: "Plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Plan", level: 1 })).toBeVisible();
}

const outcomeCard = (page: Page, title: string) => page.getByRole("region", { name: title });

test("create an Outcome with a Why, add a Project under it, and one in Life admin", async ({ page }) => {
  await startDemo(page);

  await page.getByRole("button", { name: "+ New Outcome" }).click();
  const form = page.getByRole("form", { name: "New Outcome" });
  await form.getByLabel("Title").fill("Write a book");
  await form.getByLabel("Why").fill("I have something worth saying.");
  await form.getByRole("button", { name: "Add Outcome" }).click();

  // The demo already has 3 active Outcomes, so one steps aside.
  const ask = page.getByRole("dialog", { name: "Which Outcome moves to Someday?" });
  await ask.getByLabel("Look after my health").check();
  await ask.getByRole("button", { name: "Move to Someday" }).click();

  const card = outcomeCard(page, "Write a book");
  await expect(card.getByText("I have something worth saying.")).toBeVisible();

  await card.getByRole("button", { name: "+ Add project" }).click();
  const projectForm = card.getByRole("form", { name: "New project in Write a book" });
  await projectForm.getByLabel("Title").fill("Outline chapter one");
  await projectForm.getByRole("button", { name: "Add project" }).click();
  await expect(card.getByRole("list", { name: "Projects in Write a book" })).toContainText("Outline chapter one");

  const lifeAdmin = outcomeCard(page, "Life admin");
  await lifeAdmin.getByRole("button", { name: "+ Add project to Life admin" }).click();
  await lifeAdmin.getByLabel("Title").fill("Renew car registration");
  await lifeAdmin.getByRole("button", { name: "Add project" }).click();
  await expect(lifeAdmin.getByRole("list", { name: "Projects in Life admin" })).toContainText("Renew car registration");

  await page.reload();
  await expect(outcomeCard(page, "Write a book")).toContainText("Outline chapter one");
});

test("rename an Outcome and edit its Why", async ({ page }) => {
  await startDemo(page);
  const card = outcomeCard(page, "Get more project work");
  await card.getByRole("button", { name: "Edit Get more project work" }).click();
  await card.getByLabel("Title").fill("Get more freelance work");
  await card.getByLabel("Why").fill("Choose work I love.");
  await card.getByRole("button", { name: "Save" }).click();

  const renamed = outcomeCard(page, "Get more freelance work");
  await expect(renamed.getByText("Choose work I love.")).toBeVisible();
  await expect(renamed).toContainText("Set up a client pipeline");
});

test("move a Project to Life admin and back to an Outcome", async ({ page }) => {
  await startDemo(page);
  await page.getByLabel("Move Refresh my website").selectOption({ label: "Life admin" });
  await expect(outcomeCard(page, "Life admin")).toContainText("Refresh my website");
  await expect(outcomeCard(page, "Get more project work")).not.toContainText("Refresh my website");

  await page.getByLabel("Move Refresh my website").selectOption({ label: "Grow closer to Jesus" });
  await expect(outcomeCard(page, "Grow closer to Jesus")).toContainText("Refresh my website");
  await expect(outcomeCard(page, "Life admin")).not.toContainText("Refresh my website");
});

test("an Outcome needs a title", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "+ New Outcome" }).click();
  const form = page.getByRole("form", { name: "New Outcome" });
  await form.getByLabel("Title").fill("   ");
  await form.getByRole("button", { name: "Add Outcome" }).click();
  await expect(form.getByText("Give it a title.")).toBeVisible();
});
