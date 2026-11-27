import { checked, expect, signIn, test } from "./fixtures";

test("records supplier quotes and ranks current prices for an ingredient", async ({ account, page }) => {
  const { db, venue } = account;
  checked(await db.from("ingredients").insert({
    venue_id: venue.id, name: "Test ulje", unit: "l", price: 200,
  }).select("id").single());

  await signIn(page, account, "/suppliers");
  for (const name of ["Dobavljač A", "Dobavljač B"]) {
    await page.getByLabel("Naziv dobavljača").fill(name);
    await page.getByRole("button", { name: "Dodaj dobavljača" }).click();
    await expect(page.getByRole("option", { name })).toHaveCount(1);
  }

  for (const [name, price] of [["Dobavljač A", "150"], ["Dobavljač B", "120"]]) {
    await page.getByLabel("Dobavljač", { exact: true }).selectOption({ label: name });
    await page.getByLabel("Cena po jedinici").fill(price);
    await page.getByRole("button", { name: "Sačuvaj cenu" }).click();
    await expect(page.getByRole("row").filter({ hasText: name })).toContainText(price);
  }
  const prices = page.getByRole("table").getByRole("row");
  await expect(prices.nth(1)).toContainText("Dobavljač B");
  await expect(prices.nth(2)).toContainText("Dobavljač A");
});
