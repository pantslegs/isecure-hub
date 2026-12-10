import { test, expect } from "@playwright/test";
test("employee journey, editorial navigation, highlights and display preferences", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Enter development workspace" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Alex." }),
  ).toBeVisible();
  await expect(page.locator(".roadmap li")).toHaveCount(6);
  const meta = await (await page.request.get("/api/home")).json();
  const assignment = meta.enrollments.find(
    (a: { kind: string }) => a.kind === "course",
  );
  const detail = await (
    await page.request.get("/api/enroll/" + assignment.id)
  ).json();
  await expect(
    page.locator(".roadmap li").filter({ has: page.locator("a") }),
  ).toHaveCount(
    detail.modules.filter((m: { unlocked: boolean }) => m.unlocked).length +
      Number(detail.modules.every((m: { passed: boolean }) => m.passed)),
  );
  await expect(page.locator(".roadmap .locked a")).toHaveCount(0);
  await page.locator(".roadmap li a").first().click();
  await expect(page.locator("details.module[open]").first()).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Home", exact: true })
    .click();
  const carousel = page.getByRole("region", {
    name: "Announcements and highlights",
  });
  const first = await carousel.locator(".highlight-story strong").innerText();
  await carousel.getByRole("button", { name: "Next highlight" }).click();
  await expect(carousel.locator(".highlight-story strong")).not.toHaveText(
    first,
  );
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Knowledge Hub" })
    .click();
  await page.locator(".featured-story").click();
  await expect(page.locator("article .article-body")).toBeVisible();
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByLabel("Color theme").selectOption("dark");
  await page.getByLabel("Training and assessment reminders").uncheck();
  await page.getByLabel("Reduce motion in this workspace").check();
  await page.reload();
  await expect(page.getByLabel("Color theme")).toHaveValue("dark");
  await expect(
    page.getByLabel("Training and assessment reminders"),
  ).not.toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
  await page.getByLabel("Color theme").selectOption("light");
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByRole("button", { name: "Toggle navigation" }).click();
    await page
      .getByRole("dialog", { name: "Navigation" })
      .getByRole("link", { name: "Home", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
