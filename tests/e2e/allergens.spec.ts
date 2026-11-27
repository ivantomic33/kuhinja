import { checked, expect, signIn, test } from "./fixtures";

test("combines ingredient allergens and prints the menu matrix", async ({ account, page }) => {
  const { db, venue } = account;
  const ingredients = checked(await db.from("ingredients").insert([
    { venue_id: venue.id, name: "Test brašno", unit: "kg", price: 100 },
    { venue_id: venue.id, name: "Test mleko", unit: "l", price: 100 },
  ]).select("id"));
  const recipe = checked(await db.from("recipes").insert({
    venue_id: venue.id, name: "Test palačinke",
  }).select("id").single());

  checked(await db.from("recipe_items").insert(ingredients.map(({ id }) => ({
    recipe_id: recipe.id, ingredient_id: id, quantity: 1,
  }))).select("id"));
  for (const [index, code] of ["gluten", "mleko"].entries()) {
    const { error } = await db.rpc("set_ingredient_allergens", {
      p_ingredient_id: ingredients[index].id, p_items: [{ code, presence: "contains" }],
    });
    expect(error).toBeNull();
  }

  await signIn(page, account, "/allergens/print");
  const table = page.getByRole("table");
  const recipeRow = table.getByRole("row").filter({ hasText: "Test palačinke" });
  await expect(table.getByRole("columnheader")).toHaveCount(15);
  await expect(recipeRow.getByRole("cell", { name: /— sadrži$/i })).toHaveCount(2);
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "true"; }; });
  await page.getByRole("button", { name: "Štampaj tabelu" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "true");
});
