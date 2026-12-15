import { expect, test } from "@playwright/test";

test("the sign-in screen loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Planner" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeEnabled();
});

test("Google sign-in asks for calendar access with offline access", async ({ page }) => {
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Pretend Google</h1>" }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.waitForURL(/accounts\.google\.com/);

  const url = new URL(page.url());
  expect(url.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/calendar.readonly");
  expect(url.searchParams.get("access_type")).toBe("offline");
  // Not forcing the consent screen means returning sign-ins don't re-ask for calendar access.
  expect(url.searchParams.get("prompt")).not.toBe("consent");
});

test("demo mode shows a banner and seeded data, and turns off again", async ({ page }) => {
  const googleRequests: string[] = [];
  page.on("request", (r) => {
    if (/google(apis)?\.com/.test(new URL(r.url()).hostname)) googleRequests.push(r.url());
  });

  await page.goto("/");
  await page.getByRole("button", { name: /try demo mode/i }).click();

  await expect(page.getByRole("status")).toHaveText(
    "Demo mode: nothing here touches your real calendar.",
  );
  await expect(page.getByText("Get more project work")).toBeVisible();
  await expect(page.getByText("Dentist")).toBeVisible();
  await expect(page.getByText("Email Sarah about the workshop")).toBeVisible();

  await page.getByRole("switch", { name: "Demo mode" }).click();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);

  expect(googleRequests).toEqual([]);
});
