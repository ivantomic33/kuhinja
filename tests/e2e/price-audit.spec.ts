import { checked, expect, signIn, test } from "./fixtures";

test("shows who changed an ingredient price and when", async ({ account, page }) => {
  const { db, venue } = account;
  const ingredient = checked(await db.from("ingredients").insert({
    venue_id: venue.id, name: "Audit brašno", unit: "kg", price: 100,
  }).select("id").single());
  const recipe = checked(await db.from("recipes").insert({
    venue_id: venue.id, name: "Audit hleb",
  }).select("id").single());
  checked(await db.from("recipe_items").insert({
    recipe_id: recipe.id, ingredient_id: ingredient.id, quantity: 1,
  }).select("id").single());
  checked(await db.from("ingredients").update({ price: 135 }).eq("id", ingredient.id).select("id").single());

  await signIn(page, account, `/recipes/${recipe.id}`);
  const entry = page.getByRole("listitem").filter({ hasText: "135,00" });
  await expect(entry).toContainText("E2E kuvar");
  await expect(entry.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
});
