import { test, expect, type Page } from "@playwright/test";
import sharp from "sharp";
async function login(page: Page, account: string) {
  await page.goto("/");
  await page.getByLabel("Development sample account").selectOption(account);
  await page
    .getByRole("button", { name: "Enter development workspace" })
    .click();
  await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
}
test("automatic announcements pause and respect motion preferences; My Training includes achievements", async ({
  page,
}) => {
  await page.clock.install();
  await login(page, "employee");
  const carousel = page.getByRole("region", {
    name: "Announcements and highlights",
  });
  const title = carousel.locator(".highlight-story strong");
  const first = await title.innerText();
  await page.mouse.move(0, 0);
  await page.clock.fastForward(8100);
  await expect(title).not.toHaveText(first);
  await carousel.getByRole("button", { name: "Pause rotation" }).click();
  const paused = await title.innerText();
  await page.clock.fastForward(16000);
  await expect(title).toHaveText(paused);
  await page.goto("/#training");
  await expect(
    page.getByRole("heading", { name: "My achievements", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".campus-course")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("Bianca uses a spacious editor, manages a heading picture, previews separate summary and body, and approves herself", async ({
  page,
}) => {
  await login(page, "bianca");
  await page.goto("/#admin/content");
  await page.getByRole("button", { name: "New draft" }).click();
  const dialog = page.getByRole("dialog", { name: "Draft publication" });
  expect((await dialog.boundingBox())!.width).toBeGreaterThan(1200);
  await page
    .getByLabel("Title", { exact: true })
    .fill("Bianca security update");
  await page
    .getByLabel("Summary (optional)", { exact: true })
    .fill("A brief introduction.");
  await page
    .getByLabel("Body", { exact: true })
    .fill("The full article starts here and explains the update.");
  await page.getByLabel("Category", { exact: true }).fill("Awareness");
  await page
    .getByLabel("Document owner", { exact: true })
    .fill("Bianca Saunar");
  const png = await sharp({
    create: { width: 120, height: 80, channels: 3, background: "#4564ac" },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel("Add picture", { exact: true })
    .setInputFiles({ name: "heading.png", mimeType: "image/png", buffer: png });
  await expect(
    page.getByText("Picture uploaded. Save the draft to apply it."),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(dialog.locator("article .publication-summary")).toHaveText(
    "A brief introduction.",
  );
  await expect(dialog.locator("article .prose")).toContainText(
    "The full article starts here",
  );
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Remove picture", exact: true })
    .click();
  await expect(page.getByLabel("Add picture", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  const row = page
    .locator(".listrow")
    .filter({ hasText: "Bianca security update" });
  await row.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(
    row.getByRole("button", { name: "Schedule", exact: true }),
  ).toBeVisible();
});
test("course authoring can add and remove library videos in the selected module and save a new draft", async ({
  page,
}) => {
  await login(page, "bianca");
  await page.goto("/#admin/training");
  const row = page
    .locator(".listrow")
    .filter({ hasText: "Information security essentials" })
    .first();
  await row
    .getByRole("button", { name: "Manage lessons and questions" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Create version" });
  expect((await dialog.boundingBox())!.width).toBeGreaterThan(1200);
  await page
    .getByRole("button", { name: "Media library", exact: true })
    .click();
  await page.getByLabel("Private videos").selectOption({ index: 1 });
  await page.getByLabel("Destination module").selectOption("1");
  const section = page.locator(".media-module-actions");
  await expect(
    section.getByRole("button", { name: "Remove from module" }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "Add selected video as a lesson" })
    .click();
  await expect(
    section.getByRole("button", { name: "Remove from module" }),
  ).toHaveCount(3);
  page.once("dialog", (d) => d.accept());
  await section
    .getByRole("button", { name: "Remove from module" })
    .last()
    .click();
  await expect(
    section.getByRole("button", { name: "Remove from module" }),
  ).toHaveCount(2);
  await dialog.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(dialog.getByText(/Draft saved. Revision/)).toBeVisible();
});
