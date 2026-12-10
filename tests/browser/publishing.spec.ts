import { test, expect, type Page } from "@playwright/test";
async function signin(page: Page, account: string) {
  await page.goto("/");
  await page.getByLabel("Development sample account").selectOption(account);
  await page
    .getByRole("button", { name: "Enter development workspace" })
    .click();
  await page
    .getByRole("heading", { name: /Welcome/i })
    .first()
    .waitFor();
}
test("partial article survives refresh and sign-in, rejects stale writes, and publishes after independent review", async ({
  page,
  browser,
}) => {
  await signin(page, "reviewer");
  await page.goto("/#admin/content");
  await page.getByRole("button", { name: "New draft" }).click();
  const title = "Draft persistence " + Date.now();
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
  await page.reload();
  let row = page.locator(".listrow").filter({ hasText: title });
  await row.getByRole("button", { name: "Edit draft" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(title);
  await page.evaluate(async () => {
    await fetch("/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  });
  await signin(page, "reviewer");
  await page.goto("/#admin/content");
  await row.getByRole("button", { name: "Edit draft" }).click();
  await page
    .getByLabel("Summary (optional)", { exact: true })
    .fill("Approved example summary");
  await page.getByLabel("Document owner").fill("Training team");
  await page.getByLabel("Category", { exact: true }).fill("Awareness");
  await page
    .getByLabel("Body", { exact: true })
    .fill("Practice verifying a request through a known contact channel.");
  const list = await (await page.request.get("/api/admin")).json();
  const before = list.publications.find(
    (d: { title: string }) => d.title === title,
  );
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
  const stale = await page.request.post("/api/admin/content", {
    headers: { Origin: "http://127.0.0.1:3180" },
    data: {
      id: before.id,
      edit_version: before.edit_version,
      kind: "article",
      title: "Stale edit",
    },
  });
  expect(stale.status()).toBe(409);
  const employee = await browser.newPage();
  await signin(employee, "employee");
  expect(
    (await employee.request.get("/api/content/" + before.id)).status(),
  ).toBe(404);
  expect(
    (
      await employee.request.post("/api/admin/content", {
        headers: { Origin: "http://127.0.0.1:3180" },
        data: { kind: "article" },
      })
    ).status(),
  ).toBe(403);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const other = await browser.newPage();
  await signin(other, "trainer");
  await other.goto("/#admin/content");
  const pending = other.locator(".listrow").filter({ hasText: title });
  await pending.getByRole("button", { name: "Approve", exact: true }).click();
  await pending.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(pending).toContainText("Published");
  expect(
    (await employee.request.get("/api/content/" + before.id)).status(),
  ).toBe(200);
  await employee.close();
  await other.close();
});
