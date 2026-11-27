import { readFile } from "node:fs/promises";
import { type Page } from "@playwright/test";
import { checked, expect, signIn, test } from "./fixtures";

async function download(page: Page, name: string, extension: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  const result = await pending;
  expect(result.suggestedFilename()).toMatch(new RegExp(`\\.${extension}$`));
  return readFile(await result.path());
}

test("downloads ingredient and recipe spreadsheets and a recipe PDF", async ({ account, page }) => {
  const { db, venue } = account;
  const ingredient = checked(await db.from("ingredients").insert({
    venue_id: venue.id, name: "Izvoz šargarepe", unit: "kg", price: 200,
  }).select("id").single());
  const recipe = checked(await db.from("recipes").insert({
    venue_id: venue.id, name: "Izvoz čorbe", portions: 2,
  }).select("id").single());
  checked(await db.from("recipe_items").insert({
    recipe_id: recipe.id, ingredient_id: ingredient.id, quantity: 0.5,
  }).select("id").single());

  await signIn(page, account, "/ingredients");
  expect((await download(page, "Preuzmi CSV", "csv")).toString()).toContain("Izvoz šargarepe");
  expect((await download(page, "Preuzmi XLSX", "xlsx")).subarray(0, 2).toString()).toBe("PK");

  await page.goto("/recipes");
  const csv = (await download(page, "Preuzmi CSV", "csv")).toString();
  expect(csv).toContain("Izvoz čorbe");
  expect(csv).toMatch(/Izvoz čorbe[^\r\n]*;50,00;/);
  expect((await download(page, "Preuzmi XLSX", "xlsx")).subarray(0, 2).toString()).toBe("PK");

  await page.goto(`/recipes/${recipe.id}`);
  expect((await download(page, "PDF kartica recepta", "pdf")).subarray(0, 5).toString()).toBe("%PDF-");
});
