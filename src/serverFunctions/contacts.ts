import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import * as contacts from "@/server/contacts";
import { invoicesOfContact } from "@/server/invoices";
import { opportunitiesOfContact } from "@/server/opportunities";
import { quotesOfContact } from "@/server/quotes";
import { viewerMiddleware } from "./viewer";

export const listContacts = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => contacts.listContactsInput.parse(data))
  .handler(({ data, context: { viewer } }) => contacts.listContacts(viewer, data));

export const pickableContacts = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => z.object({ companiesOnly: z.boolean().default(false) }).parse(data ?? {}))
  .handler(({ data, context: { viewer } }) => contacts.activeContacts(viewer, data.companiesOnly));

export const getContact = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => contacts.contactIdInput.parse(data))
  .handler(async ({ data, context: { viewer } }) => {
    const contact = await contacts.findContact(viewer, data.id);
    if (!contact) throw notFound();
    const [opportunities, quotes, invoices, people] = await Promise.all([
      opportunitiesOfContact(viewer, contact.id),
      quotesOfContact(viewer, contact.id),
      invoicesOfContact(viewer, contact.id),
      contact.isCompany ? contacts.listPeopleOf(viewer, contact.id) : Promise.resolve([]),
    ]);
    return { contact, opportunities, quotes, invoices, people };
  });

export const saveContact = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => contacts.contactInput.parse(data))
  .handler(({ data, context: { viewer } }) => contacts.saveContact(viewer, data));

export const archiveContact = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => contacts.archiveContactInput.parse(data))
  .handler(({ data, context: { viewer } }) => contacts.archiveContact(viewer, data));

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => contacts.contactIdInput.parse(data))
  .handler(({ data, context: { viewer } }) => contacts.deleteContact(viewer, data));
