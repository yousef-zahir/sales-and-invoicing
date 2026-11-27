// Shared steps for the suites: each drives the app the way a person would.
import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

export const today = () => new Date().toISOString().slice(0, 10);
export const dayOffset = (days) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

/** Opens a Select by its trigger's test id and picks the option by name. */
export async function pick(scope, testId, option) {
  const page = scope.page ? scope.page() : scope;
  await scope.getByTestId(testId).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

export function dialog(page) {
  return page.getByRole("dialog");
}

export async function saveSettings(page, { name, address, currency }) {
  await page.goto("/settings");
  await page.getByLabel("Company name").fill(name);
  await page.getByLabel("Address").fill(address);
  await page.getByLabel("Currency").fill(currency);
  await page.getByRole("button", { name: "Save company" }).click();
  await expect(page.getByText("Company saved")).toBeVisible();
}

export async function createProduct(page, { name, description = "", price, tax }) {
  await page.goto("/products");
  await page.getByRole("button", { name: "New product" }).click();
  const d = dialog(page);
  await d.getByLabel("Name").fill(name);
  if (description) await d.getByLabel("Description").fill(description);
  await d.getByLabel("Unit price").fill(String(price));
  await d.getByLabel("Tax (%)").fill(String(tax));
  await d.getByRole("button", { name: "Save" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByTestId("product-row").filter({ hasText: name })).toBeVisible();
}

export async function createContact(page, { name, company = false, parent, email = "", phone = "", address = "" }) {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "New contact" }).click();
  const d = dialog(page);
  await d.getByRole("button", { name: company ? "Company" : "Person", exact: true }).click();
  await d.getByLabel("Name").fill(name);
  if (parent) await pick(d, "contact-company-select", parent);
  if (email) await d.getByLabel("Email").fill(email);
  if (phone) await d.getByLabel("Phone").fill(phone);
  if (address) await d.getByLabel("Address").fill(address);
  await d.getByRole("button", { name: "Save" }).click();
  await page.waitForURL(/\/contacts\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  return page.url();
}

export async function createOpportunity(page, { title, contact, revenue, stage }) {
  await page.goto("/");
  await page.getByRole("button", { name: "New opportunity" }).click();
  const d = dialog(page);
  await d.getByLabel("Title").fill(title);
  await pick(d, "opportunity-contact-select", contact);
  await d.getByLabel("Expected revenue").fill(String(revenue));
  if (stage) await pick(d, "opportunity-stage-select", stage);
  await d.getByRole("button", { name: "Save" }).click();
  await expect(d).toBeHidden();
  const card = page.getByTestId("opportunity-card").filter({ hasText: title });
  await expect(card).toBeVisible();
  return card;
}

/** Creates a draft quotation for a contact from the list page; returns its URL. */
export async function createQuote(page, { contact, validUntil }) {
  await page.goto("/quotes");
  await page.getByRole("button", { name: "New quotation" }).click();
  const d = dialog(page);
  await pick(d, "quote-contact-select", contact);
  if (validUntil) await d.getByLabel("Valid until").fill(validUntil);
  await d.getByRole("button", { name: "Create" }).click();
  await page.waitForURL(/\/quotes\/[^/]+$/);
  return page.url();
}

export async function addCatalogLine(page, product, quantity = 1) {
  await page.getByRole("button", { name: "Add product" }).click();
  const d = dialog(page);
  await pick(d, "line-product-select", product);
  await d.getByLabel("Quantity").fill(String(quantity));
  await d.getByRole("button", { name: "Add" }).click();
  await expect(d).toBeHidden();
}

export async function addFreeLine(page, { description, quantity = 1, price, discount = 0, tax = 0 }) {
  await page.getByRole("button", { name: "Add line" }).click();
  const d = dialog(page);
  await d.getByLabel("Description").fill(description);
  await d.getByLabel("Quantity").fill(String(quantity));
  await d.getByLabel("Unit price").fill(String(price));
  await d.getByLabel("Discount (%)").fill(String(discount));
  await d.getByLabel("Tax (%)").fill(String(tax));
  await d.getByRole("button", { name: "Add" }).click();
  await expect(d).toBeHidden();
}

export async function createInvoice(page, { contact, invoiceDate, dueDate }) {
  await page.goto("/invoices");
  await page.getByRole("button", { name: "New invoice" }).click();
  const d = dialog(page);
  await pick(d, "invoice-contact-select", contact);
  if (invoiceDate) await d.getByLabel("Invoice date").fill(invoiceDate);
  if (dueDate) await d.getByLabel("Due date").fill(dueDate);
  await d.getByRole("button", { name: "Create" }).click();
  await page.waitForURL(/\/invoices\/[^/]+$/);
  return page.url();
}

export async function confirmAction(page, name) {
  await page.getByRole("button", { name, exact: true }).click();
  const alert = page.getByRole("alertdialog");
  await alert.getByRole("button", { name, exact: true }).click();
  await expect(alert).toBeHidden();
}
