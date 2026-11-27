// Records survive a restart of the Workers.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { addFreeLine, createContact, createProduct, createQuote, dayOffset } from "./lib.mjs";

const runtime = await startRuntime();
try {
  let page = await (await runtime.context("owner")).newPage();
  await createProduct(page, { name: "Photography half day", price: 650, tax: 20 });
  await createContact(page, { name: "Riverside Gym", company: true, email: "team@riverside.example" });
  const quoteUrl = await createQuote(page, { contact: "Riverside Gym", validUntil: dayOffset(15) });
  await addFreeLine(page, { description: "Studio hire", quantity: 2, price: 120, tax: 20 });
  await expect(page.getByTestId("total")).toContainText("288.00");

  await runtime.restart();

  page = await (await runtime.context("owner")).newPage();
  await page.goto("/products");
  await expect(page.getByTestId("product-row").filter({ hasText: "Photography half day" })).toBeVisible();
  await page.goto("/contacts");
  await expect(page.getByTestId("contact-row").filter({ hasText: "Riverside Gym" })).toBeVisible();
  await page.goto(new URL(quoteUrl).pathname);
  await expect(page.getByTestId("line-row")).toContainText("Studio hire");
  await expect(page.getByTestId("total")).toContainText("288.00");
  console.log("persistence: ok");
} finally {
  await runtime.close();
}
