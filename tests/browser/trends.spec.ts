import { test, expect } from "@playwright/test";
test("administrator inspects the compliance chart, changes the target and exports the filtered period", async ({
  page,
}) => {
  await page.goto("/#analytics");
  await page.getByLabel("Development sample account").selectOption("reviewer");
  await page
    .getByRole("button", { name: "Enter development workspace" })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Overall ISMS Training Completion Trend",
    }),
  ).toBeVisible();
  await page.getByLabel("Reporting period").selectOption("year");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByLabel("Inspect period").locator("option")).toHaveCount(
    2,
  );
  await page.getByRole("button", { name: "Set target" }).click();
  await page.getByLabel("Target completion (%)").fill("82");
  await page.getByRole("button", { name: "Save target" }).click();
  await expect(page.getByText("Target 82%", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Target 82%", { exact: true })).toBeVisible();
  await page.getByLabel("Inspect period").selectOption({ index: 0 });
  await expect(
    page.getByText("Historical coverage unavailable", { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "XLSX", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("isecure-compliance.xlsx");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", {
      name: "Overall ISMS Training Completion Trend",
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
