import { checked, expect, signIn, test } from "./fixtures";

test("logs ingredient waste and reports its cost for the selected month", async ({ account, page }) => {
  const { db, venue } = account;
  checked(await db.from("ingredients").insert({
    venue_id: venue.id, name: "Test paradajz", unit: "kg", price: 200,
  }).select("id").single());

  await signIn(page, account, "/otpad");
  await page.getByRole("button", { name: "Novi unos" }).click();
  await page.getByRole("button", { name: /test paradajz/i }).click();
  await page.getByLabel(/količina/i).fill("2");
  await page.getByRole("button", { name: "Sačuvaj otpad" }).click();
  await expect(page.getByText("Otpad je zabeležen.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Mesečni trošak otpada" }).getByText("400,00 RSD").first()).toBeVisible();

  await page.getByLabel("Mesec izveštaja").fill("2024-02");
  await page.getByRole("button", { name: "Prikaži mesec" }).click();
  await expect(page).toHaveURL(/month=2024-02/);
  await expect(page.getByText(/2024-02-01 – 2024-02-29/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Mesečni trošak otpada" }).getByText("0,00 RSD", { exact: true }).first()).toBeVisible();
});
