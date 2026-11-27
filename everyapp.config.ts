import { defineEveryApp } from "@every-app/sdk";

// defineEveryApp types the manifest. The Gateway keeps it; the Worker gets
// the bindings it lists (env.DB), never the file.
export default defineEveryApp({
  id: "sales-invoicing",
  name: "Sales and Invoicing",
  description:
    "Track deals on a pipeline, send quotations customers accept online, and invoice and record payments.",
  icon: "/icon.svg",
  resources: {
    // Contacts, catalog, pipeline, quotations, invoices and payments.
    d1: ["DB"],
  },
  // Every member works the pipeline; admins manage the catalog and settings.
  access: "everyone",
  capabilities: {
    // In the optional "quote-email" feature below.
    email: {
      access: "write",
      why: "Emails a quotation's link to the customer.",
    },
  },
  features: {
    "quote-email": {
      name: "Email quotations",
      why: "Emails a quotation's link to the customer.",
      capabilities: ["email"],
    },
  },
  // Only what customers open from a link: the quotation page and the answer
  // it posts, and the posted-invoice page. Each checks the random token in
  // the path itself (src/serverFunctions/public.ts, src/routes/q/).
  public: [
    { path: "/q/:token", methods: ["GET"] },
    { path: "/q/:token/respond", methods: ["POST"] },
    { path: "/i/:token", methods: ["GET"] },
  ],
  // The scripts and styles those pages load, and the icon.
  publicAssets: ["/assets/**", "/icon.svg"],
});
