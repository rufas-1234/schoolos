import { expect, test } from "@playwright/test";

test("keeps the setup token available while removing it from the address bar", async ({ page }) => {
  const token = "2f6d2c4a-77d5-4e42-9f22-4fdc8213cc7e." + "A".repeat(43);

  await page.goto(`/account/setup#${token}`);

  await expect(page.getByLabel("New password")).toBeVisible();
  await expect(page.getByLabel("Confirm password")).toBeVisible();
  await expect(page.getByText(/This setup link is missing or invalid/)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");
});
