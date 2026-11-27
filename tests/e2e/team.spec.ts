import { checked, createAccount, expect, signIn, test } from "./fixtures";

test("shares a viewer invitation and opens the invited workspace", async ({ account, page, browser }) => {
  const guest = await createAccount();
  checked(await account.db.from("ingredients").insert({
    venue_id: account.venue.id, name: "Deljeni test sastojak", unit: "kg", price: 100,
  }).select("id").single());
  await signIn(page, account, "/settings/tim");
  await page.getByRole("textbox", { name: /e-pošt|email/i }).fill(guest.email);
  await page.getByLabel("Uloga", { exact: true }).selectOption("viewer");
  await page.getByRole("button", { name: "Napravi link pozivnice" }).click();
  const path = await page.getByLabel("Link pozivnice").inputValue();
  const invite = new URL(path).pathname;
  const guestPage = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    await signIn(guestPage, guest, invite);
    await guestPage.getByRole("button", { name: /prihvati/i }).click();
    await guestPage.waitForURL(/dashboard|settings/);
    await guestPage.goto("/ingredients");
    await expect(guestPage.getByText("Deljeni test sastojak", { exact: true }).first()).toBeVisible();
    await expect(guestPage.getByRole("button", { name: "Izmeni", exact: true })).toHaveCount(0);
  } finally {
    await guestPage.close();
  }
});
