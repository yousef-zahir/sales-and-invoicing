// The lead-to-cash journey, F001–F007, through the released archive.
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import {
  addCatalogLine, addFreeLine, confirmAction, createContact, createInvoice,
  createOpportunity, createProduct, dayOffset, dialog, pick, saveSettings, today,
} from "./lib.mjs";

const runtime = await startRuntime();
try {
  const page = await (await runtime.context("owner")).newPage();

  // F007: company details and pipeline stages (admin).
  await saveSettings(page, {
    name: "Harbor Lane Design",
    address: "18 Quay Street\nPortsmouth",
    currency: "EUR",
  });
  const stages = page.getByTestId("stage-row");
  await expect(stages).toHaveText([/New/, /Qualified/, /Proposal/, /Negotiation/]);
  await page.getByRole("button", { name: "Add stage" }).click();
  await dialog(page).getByLabel("Name").fill("Discovery call");
  await dialog(page).getByLabel("Default probability (%)").fill("20");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(stages).toHaveCount(5);
  await page.getByRole("button", { name: "Move Discovery call up" }).click();
  await expect(stages.nth(3)).toContainText("Discovery call");
  await page.getByRole("button", { name: "Edit Discovery call" }).click();
  await dialog(page).getByLabel("Name").fill("Scoping");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(stages.nth(3)).toContainText("Scoping");
  await expect(stages.nth(3)).toContainText("20%");
  await page.getByRole("button", { name: "Delete Scoping" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(stages).toHaveCount(4);

  // F002: catalog.
  await createProduct(page, { name: "Brand identity package", description: "Logo, palette and type system", price: 2400, tax: 20 });
  await createProduct(page, { name: "Website hosting (yearly)", price: 300, tax: 20 });
  await createProduct(page, { name: "Old print bundle", price: 90, tax: 10 });
  await page.getByLabel("Search products").fill("hosting");
  await expect(page.getByTestId("product-row")).toHaveCount(1);
  await page.getByLabel("Search products").fill("");
  const oldRow = page.getByTestId("product-row").filter({ hasText: "Old print bundle" });
  await oldRow.getByRole("button", { name: "Archive" }).click();
  await expect(oldRow).toBeHidden();

  // F001: contacts, search, filter, sort.
  const company = await createContact(page, { name: "Bluebird Bakery", company: true, email: "hello@bluebird.example", phone: "+44 20 7946 0101", address: "4 Mill Road, Leeds" });
  await createContact(page, { name: "Maya Chen", parent: "Bluebird Bakery", email: "maya@bluebird.example" });
  await createContact(page, { name: "Orchard Cycles", company: true, email: "shop@orchard.example" });
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Companies", exact: true }).click();
  await expect(page.getByTestId("contact-row")).toHaveCount(2);
  await page.getByRole("button", { name: "Name" }).click(); // toggle to descending
  await expect(page.getByTestId("contact-row").first()).toContainText("Orchard Cycles");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByLabel("Search contacts").fill("maya");
  await expect(page.getByTestId("contact-row")).toHaveCount(1);
  await expect(page.getByTestId("contact-row")).toContainText("Bluebird Bakery");

  // F003: pipeline board.
  const card = await createOpportunity(page, { title: "Bakery rebrand", contact: "Bluebird Bakery", revenue: 12000 });
  const newCol = page.getByTestId("stage-column").filter({ has: page.getByRole("heading", { name: "New" }) });
  const qualCol = page.getByTestId("stage-column").filter({ has: page.getByRole("heading", { name: "Qualified" }) });
  const propCol = page.getByTestId("stage-column").filter({ has: page.getByRole("heading", { name: "Proposal" }) });
  await expect(newCol.getByTestId("stage-count")).toHaveText("1");
  await expect(newCol.getByTestId("stage-total")).toContainText("12,000");
  await card.getByRole("button", { name: "Move Bakery rebrand" }).click();
  await page.getByRole("menuitem", { name: "Qualified" }).click();
  await expect(qualCol.getByTestId("opportunity-card").filter({ hasText: "Bakery rebrand" })).toBeVisible();
  await expect(newCol.getByTestId("stage-count")).toHaveText("0");
  await qualCol.getByTestId("opportunity-card").filter({ hasText: "Bakery rebrand" }).dragTo(propCol.getByTestId("stage-drop"));
  await expect(propCol.getByTestId("opportunity-card").filter({ hasText: "Bakery rebrand" })).toBeVisible();
  await page.reload();
  await expect(propCol.getByTestId("opportunity-card").filter({ hasText: "Bakery rebrand" })).toBeVisible();
  await expect(propCol.getByTestId("stage-total")).toContainText("12,000");

  // Lost with a reason, then reopened.
  await createOpportunity(page, { title: "Cycle shop signage", contact: "Orchard Cycles", revenue: 3500 });
  await page.getByTestId("opportunity-card").filter({ hasText: "Cycle shop signage" }).getByRole("link", { name: "Cycle shop signage" }).click();
  await page.getByRole("button", { name: "Mark lost" }).click();
  await dialog(page).getByLabel("Reason").fill("Chose a local printer");
  await dialog(page).getByRole("button", { name: "Mark lost" }).click();
  await expect(page.getByTestId("opportunity-status")).toHaveText("Lost");
  await expect(page.getByText("Chose a local printer")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("opportunity-card").filter({ hasText: "Cycle shop signage" })).toHaveCount(0);
  await page.getByRole("button", { name: "Lost", exact: true }).click();
  await page.getByRole("link", { name: "Cycle shop signage" }).click();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByTestId("opportunity-status")).toHaveText("Open");

  // F004: activities.
  await page.goto("/");
  await page.getByRole("link", { name: "Bakery rebrand" }).click();
  const oppUrl = page.url();
  await page.getByRole("button", { name: "Schedule activity" }).click();
  await pick(dialog(page), "activity-type-select", "Call");
  await dialog(page).getByLabel("Summary").fill("Walk through the moodboard");
  await dialog(page).getByLabel("Due date").fill(today());
  await dialog(page).getByRole("button", { name: "Schedule" }).click();
  await page.getByRole("button", { name: "Schedule activity" }).click();
  await pick(dialog(page), "activity-type-select", "Email");
  await dialog(page).getByLabel("Summary").fill("Send revised timeline");
  await dialog(page).getByLabel("Due date").fill(dayOffset(-2));
  await dialog(page).getByRole("button", { name: "Schedule" }).click();
  await page.getByRole("button", { name: "Schedule activity" }).click();
  await pick(dialog(page), "activity-type-select", "Meeting");
  await dialog(page).getByLabel("Summary").fill("Tasting session");
  await dialog(page).getByLabel("Due date").fill(dayOffset(5));
  await dialog(page).getByRole("button", { name: "Schedule" }).click();
  const acts = page.getByTestId("activity-row");
  await expect(acts.filter({ hasText: "Walk through the moodboard" })).toContainText("Today");
  await expect(acts.filter({ hasText: "Send revised timeline" })).toContainText("Overdue");
  await expect(acts.filter({ hasText: "Tasting session" })).toContainText("Planned");

  await page.goto("/activities");
  await expect(page.getByTestId("activities-overdue")).toContainText("Send revised timeline");
  await expect(page.getByTestId("activities-today")).toContainText("Walk through the moodboard");
  await expect(page.getByTestId("activities-upcoming")).toContainText("Tasting session");
  await page.getByTestId("activities-today").getByRole("link", { name: /Bakery rebrand/ }).click();
  await page.waitForURL(oppUrl);
  await acts.filter({ hasText: "Walk through the moodboard" }).getByRole("button", { name: "Done" }).click();
  await dialog(page).getByLabel("Note").fill("They loved the warm palette");
  await dialog(page).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByTestId("history")).toContainText("They loved the warm palette");
  await acts.filter({ hasText: "Tasting session" }).getByRole("button", { name: "Cancel activity" }).click();
  await expect(acts).toHaveCount(1);
  await expect(page.getByTestId("history")).toContainText("Tasting session");

  // F005: a quotation from the opportunity.
  await page.getByRole("button", { name: "New quotation" }).click();
  await dialog(page).getByLabel("Valid until").fill(dayOffset(30));
  await dialog(page).getByRole("button", { name: "Create" }).click();
  await page.waitForURL(/\/quotes\/[^/]+$/);
  const quoteUrl = page.url();
  await addCatalogLine(page, "Brand identity package", 1);
  await addFreeLine(page, { description: "Rush delivery", quantity: 1, price: 500, discount: 10, tax: 20 });
  await expect(page.getByTestId("line-row")).toHaveCount(2);
  await expect(page.getByTestId("untaxed")).toContainText("2,850.00");
  await expect(page.getByTestId("tax")).toContainText("570.00");
  await expect(page.getByTestId("total")).toContainText("3,420.00");
  // Catalog edits leave the line alone.
  const quoteNumber = (await page.getByRole("heading", { level: 1 }).textContent()).trim();
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByTestId("quote-status")).toHaveText("Sent");
  await expect(page.getByRole("button", { name: "Add product" })).toHaveCount(0);
  const link = await page.getByTestId("customer-link").inputValue();
  expect(new URL(link).hostname).toBe(runtime.hostname);
  await expect(page.getByRole("button", { name: "Email link" })).toHaveCount(0);

  await page.goto("/products");
  await page.getByTestId("product-row").filter({ hasText: "Brand identity package" }).getByRole("button", { name: "Edit" }).click();
  await dialog(page).getByLabel("Unit price").fill("2600");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("product-row").filter({ hasText: "Brand identity package" })).toContainText("2,600.00");
  await page.goto(quoteUrl);
  await expect(page.getByTestId("total")).toContainText("3,420.00");

  // The customer's link, without signing in.
  const path = new URL(link).pathname;
  const publicGet = await runtime.fetch(path);
  expect(publicGet.status).toBe(200);
  const publicHtml = await publicGet.text();
  expect(publicHtml).toContain("Harbor Lane Design");
  expect(publicHtml).toContain(quoteNumber);
  expect((await runtime.fetch("/q/not-a-real-token")).status).toBe(404);
  const anon = await (await runtime.context(null)).newPage();
  await anon.goto(path);
  await expect(anon.getByTestId("total")).toContainText("3,420.00");
  await expect(anon.getByText("Brand identity package")).toBeVisible();
  await anon.getByLabel("Your name").fill("Maya Chen");
  await anon.getByRole("button", { name: "Accept" }).click();
  await expect(anon.getByTestId("quote-response")).toContainText("Accepted by Maya Chen");
  // A second answer changes nothing.
  const again = await runtime.fetch(`${path}/respond`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "action=decline",
  });
  expect(again.status).toBe(409);

  await page.goto(quoteUrl);
  await expect(page.getByTestId("quote-status")).toHaveText("Accepted");
  await expect(page.getByTestId("customer-response")).toContainText("Maya Chen");
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByTestId("quote-status")).toHaveText("Sales order");

  // F006: invoice from the order, post, pay, credit.
  await page.getByRole("button", { name: "Create invoice" }).click();
  await page.waitForURL(/\/invoices\/[^/]+$/);
  const invoiceUrl = page.url();
  await expect(page.getByTestId("line-row")).toHaveCount(2);
  await expect(page.getByTestId("total")).toContainText("3,420.00");
  await page.getByLabel("Due date").fill(dayOffset(14));
  await page.getByRole("button", { name: "Save dates" }).click();
  await confirmAction(page, "Post");
  await expect(page.getByTestId("invoice-status")).toHaveText("Open");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^INV-\d{4}$/);
  await expect(page.getByRole("button", { name: "Add line" })).toHaveCount(0);
  await page.getByRole("button", { name: "Register payment" }).click();
  await dialog(page).getByLabel("Amount").fill("5000");
  await dialog(page).getByRole("button", { name: "Record payment" }).click();
  await expect(dialog(page).getByRole("alert")).toBeVisible();
  await dialog(page).getByLabel("Amount").fill("1000");
  await pick(dialog(page), "payment-method-select", "Bank transfer");
  await dialog(page).getByLabel("Memo").fill("Deposit");
  await dialog(page).getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByTestId("invoice-status")).toHaveText("Partially paid");
  await expect(page.getByTestId("amount-due")).toContainText("2,420.00");
  const invLink = await page.getByTestId("customer-link").inputValue();
  expect(new URL(invLink).hostname).toBe(runtime.hostname);

  await page.getByRole("button", { name: "Credit note" }).click();
  await page.waitForURL((u) => u.href !== invoiceUrl);
  await page.getByRole("button", { name: "Remove Brand identity package" }).click();
  await expect(page.getByTestId("total")).toContainText("540.00");
  await confirmAction(page, "Post");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^CN-\d{4}$/);
  await page.goto(invoiceUrl);
  await expect(page.getByTestId("amount-due")).toContainText("1,880.00");
  await page.getByRole("button", { name: "Register payment" }).click();
  await dialog(page).getByLabel("Amount").fill("1880");
  await dialog(page).getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByTestId("invoice-status")).toHaveText("Paid");

  const invPage = await anon.context().newPage();
  await invPage.goto(new URL(invLink).pathname);
  await expect(invPage.getByTestId("total")).toContainText("3,420.00");
  await expect(invPage.getByText("Harbor Lane Design")).toBeVisible();
  await expect(invPage.getByRole("button")).toHaveCount(0);

  // An overdue invoice made by hand, and the list's filters and totals.
  await createInvoice(page, { contact: "Orchard Cycles", invoiceDate: dayOffset(-40), dueDate: dayOffset(-10) });
  await addCatalogLine(page, "Website hosting (yearly)", 2);
  await expect(page.getByTestId("total")).toContainText("720.00");
  await confirmAction(page, "Post");
  await expect(page.getByTestId("invoice-overdue")).toBeVisible();
  await page.goto("/invoices");
  await page.getByRole("button", { name: "Overdue", exact: true }).click();
  await expect(page.getByTestId("invoice-row")).toHaveCount(1);
  await expect(page.getByTestId("invoice-row")).toContainText("Orchard Cycles");
  await expect(page.getByTestId("total-due")).toContainText("720.00");
  await page.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(page.getByTestId("invoice-row")).toHaveCount(1);

  // Archived contacts can't be picked for new documents.
  await page.goto(company.replace(/\/contacts\/.*/, "/contacts"));
  await createContact(page, { name: "Closed Corner Shop", company: true });
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await page.waitForURL(/\/contacts$/);
  await page.goto(company);
  await expect(page.getByTestId("related-opportunities")).toContainText("Bakery rebrand");
  await expect(page.getByTestId("related-quotes")).toContainText(quoteNumber);
  await expect(page.getByTestId("related-invoices")).toContainText(/INV-\d{4}/);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog").getByRole("alert")).toContainText("Archive");
  await page.getByRole("alertdialog").getByRole("button", { name: "Keep" }).click();
  await createContact(page, { name: "Pinecone Cafe", company: true });
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByTestId("contact-archived")).toBeVisible();
  await page.goto("/quotes");
  await page.getByRole("button", { name: "New quotation" }).click();
  await dialog(page).getByTestId("quote-contact-select").click();
  await expect(page.getByRole("option", { name: "Bluebird Bakery", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "Pinecone Cafe" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  // Won leaves the board; the filter shows it.
  await page.goto(oppUrl);
  await page.getByRole("button", { name: "Mark won" }).click();
  await expect(page.getByTestId("opportunity-status")).toHaveText("Won");
  await page.goto("/");
  await expect(page.getByTestId("opportunity-card").filter({ hasText: "Bakery rebrand" })).toHaveCount(0);
  await page.getByRole("button", { name: "Won", exact: true }).click();
  await expect(page.getByRole("link", { name: "Bakery rebrand" })).toBeVisible();

  // A board that looks like real use, for the picture.
  await createOpportunity(page, { title: "Florist web shop", contact: "Orchard Cycles", revenue: 8200, stage: "Qualified" });
  await createOpportunity(page, { title: "Menu redesign", contact: "Bluebird Bakery", revenue: 1800, stage: "Proposal" });
  await createOpportunity(page, { title: "Spring campaign posters", contact: "Orchard Cycles", revenue: 2600, stage: "Negotiation" });
  await createOpportunity(page, { title: "Loyalty card print run", contact: "Bluebird Bakery", revenue: 950 });
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByTestId("stage-column")).toHaveCount(4);
  await runtime.assertBackLink(page);
  await page.mouse.move(0, 0);
  await runtime.screenshot(page);

  // Phone-sized smoke.
  const phone = await (await runtime.context("member", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await phone.goto("/");
  await expect(phone.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
  await expect(phone.getByRole("button", { name: "New opportunity" })).toBeVisible();
  await phone.goto("/contacts");
  await expect(phone.getByTestId("contact-row").first()).toBeVisible();
  console.log("behavior: ok");
} finally {
  await runtime.close();
}
