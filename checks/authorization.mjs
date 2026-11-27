// Who may do what: X001 (the Gateway signs people in) and every F's rules.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import {
  addFreeLine, confirmAction, createContact, createInvoice, createOpportunity,
  createProduct, createQuote, dayOffset, dialog,
} from "./lib.mjs";

const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(["/", "/contacts", "/products", "/quotes", "/invoices", "/activities"]);

  // No sign-in of the app's own.
  for (const path of ["/login", "/signin", "/signup", "/register", "/logout", "/account"]) {
    const res = await runtime.fetch(path, { role: "member" });
    expect(res.status, path).toBe(404);
    expect(await res.text()).not.toMatch(/type="password"/);
  }

  const owner = await (await runtime.context("owner")).newPage();
  const member = await (await runtime.context("member")).newPage();

  // Settings are admin-only.
  const memberSettings = await runtime.fetch("/settings", { role: "member" });
  expect(memberSettings.status).toBe(403);
  expect(await memberSettings.text()).not.toContain("Save company");
  await member.goto("/settings");
  await expect(member.getByTestId("admin-only")).toBeVisible();
  await expect(member.getByLabel("Company name")).toHaveCount(0);
  await expect(member.getByRole("button", { name: "Add stage" })).toHaveCount(0);

  // The catalog: members browse, admins edit.
  await createProduct(owner, { name: "Logo refresh", price: 800, tax: 20 });
  await member.goto("/products");
  await expect(member.getByTestId("product-row").filter({ hasText: "Logo refresh" })).toBeVisible();
  await expect(member.getByRole("button", { name: "New product" })).toHaveCount(0);
  await expect(member.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(member.getByRole("button", { name: "Archive", exact: true })).toHaveCount(0);

  // Owner's private records.
  const contactUrl = await createContact(owner, { name: "Fernhill Dental", company: true });
  const ownerCard = await createOpportunity(owner, { title: "Clinic signage refresh", contact: "Fernhill Dental", revenue: 4100 });
  await ownerCard.getByRole("link", { name: "Clinic signage refresh" }).click();
  const oppPath = new URL(owner.url()).pathname;
  const quoteUrl = await createQuote(owner, { contact: "Fernhill Dental", validUntil: dayOffset(20) });
  const quotePath = new URL(quoteUrl).pathname;
  await addFreeLine(owner, { description: "Signage survey", price: 250, tax: 20 });
  await owner.getByRole("button", { name: "Mark as sent" }).click();
  const link = await owner.getByTestId("customer-link").inputValue();
  const invoiceUrl = await createInvoice(owner, { contact: "Fernhill Dental", dueDate: dayOffset(30) });
  const invoicePath = new URL(invoiceUrl).pathname;
  await addFreeLine(owner, { description: "Survey visit", price: 250, tax: 20 });

  // A draft invoice has no customer link.
  await expect(owner.getByTestId("customer-link")).toHaveCount(0);
  await confirmAction(owner, "Post");
  const invLink = await owner.getByTestId("customer-link").inputValue();

  // The member can't read them...
  for (const path of [oppPath, quotePath, invoicePath]) {
    const res = await runtime.fetch(path, { role: "member" });
    expect(res.status, path).toBe(404);
    const body = await res.text();
    expect(body).not.toContain("Clinic signage refresh");
    expect(body).not.toContain("Signage survey");
    expect(body).not.toContain("Survey visit");
  }
  for (const [path, text] of [["/", "Clinic signage refresh"], ["/quotes", "Fernhill Dental"], ["/invoices", "Fernhill Dental"]]) {
    await member.goto(path);
    await member.getByRole("button", { name: "All", exact: true }).click();
    await expect(member.getByText(text)).toHaveCount(0);
  }
  // ...even through the shared contact.
  await member.goto(new URL(contactUrl).pathname);
  await expect(member.getByRole("heading", { level: 1 })).toHaveText("Fernhill Dental");
  await expect(member.getByTestId("related-opportunities")).not.toContainText("Clinic signage refresh");
  await expect(member.getByTestId("related-quotes")).not.toContainText("Q-");
  await expect(member.getByTestId("related-invoices")).not.toContainText("INV-");

  // The member's own opportunity: theirs to change, and visible to admins.
  const memberCard = await createOpportunity(member, { title: "Waiting room artwork", contact: "Fernhill Dental", revenue: 900 });
  await memberCard.getByRole("link", { name: "Waiting room artwork" }).click();
  const memberOppPath = new URL(member.url()).pathname;
  await member.getByRole("button", { name: "Mark won" }).click();
  await expect(member.getByTestId("opportunity-status")).toHaveText("Won");
  await owner.goto(memberOppPath);
  await expect(owner.getByRole("heading", { level: 1 })).toHaveText("Waiting room artwork");
  // Only admins pick the salesperson.
  await member.getByRole("button", { name: "Edit" }).click();
  await expect(dialog(member).getByTestId("opportunity-owner-select")).toHaveCount(0);
  await member.keyboard.press("Escape");
  await owner.getByRole("button", { name: "Edit" }).click();
  await expect(dialog(owner).getByTestId("opportunity-owner-select")).toBeVisible();
  await owner.keyboard.press("Escape");

  // Public links show only customer-facing fields.
  const pub = await (await runtime.fetch(new URL(link).pathname)).text();
  expect(pub).toContain("Signage survey");
  expect(pub).not.toContain("owner@example.test");
  expect(pub).not.toContain("Clinic signage refresh");
  const pubInv = await runtime.fetch(new URL(invLink).pathname);
  expect(pubInv.status).toBe(200);
  expect(await pubInv.text()).not.toContain("owner@example.test");
  expect((await runtime.fetch("/i/not-a-real-token")).status).toBe(404);
  // A guessed id is not a token.
  expect((await runtime.fetch(`/q/${quotePath.split("/").pop()}`)).status).toBe(404);
  expect((await runtime.fetch(`/i/${invoicePath.split("/").pop()}`)).status).toBe(404);
  // Public routes are read-only apart from a quotation's answer.
  expect((await runtime.fetch(new URL(invLink).pathname, { method: "POST" })).status).not.toBe(200);
  // An outsider gets nothing private, and no member page.
  expect((await runtime.fetch(quotePath, { role: "outsider" })).status).not.toBe(200);
  console.log("authorization: ok");
} finally {
  await runtime.close();
}
