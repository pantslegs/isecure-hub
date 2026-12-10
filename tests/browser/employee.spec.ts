import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { courseModule } from "../../src/curriculum.ts";
const modules = courseModule
  .array()
  .parse(JSON.parse(await readFile("sample/curriculum.json", "utf8")));
async function login(p: Page, role = "employee") {
  await p.goto("/");
  await p.getByLabel("Development sample account").selectOption(role);
  await p.getByRole("button", { name: "Enter development workspace" }).click();
  await expect(p.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
}
async function answer(
  p: Page,
  items: (typeof modules)[number]["quiz"],
  pass: boolean,
) {
  for (const q of items) {
    const field = p
      .locator("fieldset")
      .filter({ has: p.locator("legend").filter({ hasText: q.prompt }) });
    await field
      .getByRole("radio", {
        name: q.options[pass ? q.correct : (q.correct + 1) % q.options.length],
        exact: true,
      })
      .check();
  }
  await p.getByRole("button", { name: "Submit answers" }).click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(
    p
      .getByRole("status")
      .filter({ hasText: pass ? "Passed" : "More practice needed" }),
  ).toBeVisible();
}
test("employee completes the real-time curriculum, passes the final, and appears in the admin report", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Start learning" }).click();
  await expect(
    page.getByRole("button", { name: "Begin assessment" }),
  ).toBeDisabled();
  for (const [i, m] of modules.entries()) {
    const section = page.locator("details.module").nth(i);
    for (const l of m.lessons) {
      await section
        .getByRole("button", {
          name: new RegExp(l.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        })
        .click();
      await page.locator("video").evaluate(async (video: HTMLVideoElement) => {
        video.muted = true;
        await video.play();
      });
      await expect(
        page.getByRole("status").filter({ hasText: "Lesson complete" }),
      ).toBeVisible({ timeout: 85000 });
      await page
        .getByRole("button", { name: "Return to learning path" })
        .click();
    }
    await section.getByRole("button", { name: "Open quiz" }).click();
    if (i === 0) {
      await answer(page, m.quiz, false);
      await expect(
        page.locator("details.module").nth(1).locator("button").first(),
      ).toBeDisabled();
      await section.getByRole("button", { name: "Open quiz" }).click();
    }
    await answer(page, m.quiz, true);
  }
  await page.getByRole("button", { name: "Begin assessment" }).click();
  await answer(
    page,
    modules.flatMap((m) => m.final),
    true,
  );
  await page.getByRole("link", { name: "View achievement" }).click();
  await expect(page.getByText(/Final score 100/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Final score 100/)).toBeVisible();
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await login(admin, "reviewer");
  await admin
    .getByRole("link", { name: "Administration", exact: true })
    .click();
  await expect(
    admin
      .getByRole("row")
      .filter({ hasText: "Alex Rivera" })
      .filter({ hasText: "Information security essentials" }),
  ).toContainText("Completed");
  await ctx.close();
});
test("mobile navigation, versioned acknowledgment, session persistence and access control", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("link", { name: "Policies & Guidelines" }).click();
  await page.getByRole("link", { name: /Information handling guide/ }).click();
  await page
    .getByRole("button", { name: "I acknowledge this version" })
    .click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Acknowledgment recorded" }),
  ).toBeDisabled();
  expect((await page.request.get("/api/admin/report.csv")).status()).toBe(403);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
