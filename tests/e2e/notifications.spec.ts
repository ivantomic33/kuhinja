import { checked, expect, signIn, test } from "./fixtures";

test("shows price and recipe cost changes and persists read status", async ({ account, page }) => {
  const { db, venue } = account;
  const ingredient = checked(await db.from("ingredients").insert({
    venue_id: venue.id, name: "Test cena brašna", unit: "kg", price: 100,
  }).select("id").single());
  const recipe = checked(await db.from("recipes").insert({
    venue_id: venue.id, name: "Test trošak hleba",
  }).select("id").single());
  checked(await db.from("recipe_items").insert({
    recipe_id: recipe.id, ingredient_id: ingredient.id, quantity: 1,
  }).select("id").single());

  checked(await db.from("ingredients").update({ price: 112 }).eq("id", ingredient.id).select("id").single());
  await signIn(page, account, "/notifications");
  const price = page.getByRole("listitem").filter({ hasText: "Promena cene sastojka" });
  await expect(price).toContainText("Test cena brašna");
  await expect(page.getByText("Promena troška recepta", { exact: true })).toBeVisible();
  const markRead = price.getByRole("button", { name: "Označi kao pročitano" });
  await markRead.click();
  await expect(markRead).toHaveCount(0);
  await page.reload();
  await expect(price).toBeVisible();
  await expect(markRead).toHaveCount(0);
});
