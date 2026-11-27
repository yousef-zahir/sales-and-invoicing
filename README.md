# Sales and Invoicing

A shared sales workspace for a small team: keep customers and a product catalog, move deals across a pipeline, send quotations customers accept from a link, and turn orders into invoices with payments and credit notes.

Inspired by https://odoo.com

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Keep a shared address book of companies and people, with search, filters, sorting and paging.
- Browse a catalog of products and services with prices and tax rates; admins maintain it.
- Track opportunities on a stage board, drag them between stages, and mark them won or lost.
- Schedule calls, meetings, emails and to-dos on opportunities and work through your own list.
- Build quotations, share a link the customer accepts by typing their name, and confirm them as orders.
- Post numbered invoices, record payments, issue credit notes and see what is overdue.
- Set the company name, address and currency, and the pipeline's stages (admins only).

Left out: accounts and sign-in, which your Gateway handles; the rest of a full business suite (accounting, inventory, HR, website); online card payments and bank feeds; AI lead scoring and lead capture; chat, SMS and phone; price lists, variants and quote templates; recurring or multi-currency invoicing; reporting dashboards and marketplace integrations; mobile apps.

## Setup

```sh
pnpm install
pnpm dev            # run locally behind the local launcher
pnpm test           # unit tests
pnpm run deploy     # deploy to your Gateway
```

Or install the release with `pnpm everyapp install <repository url>`. The app needs no secrets or settings. Every member of the organization can open it; owners and admins manage the catalog, stages and company details.

Optional: emailing quotation links uses the Gateway's email capability (feature "Email quotations"). Turn it on with `pnpm everyapp configure sales-invoicing`; without it, members copy the link instead.

## Limitations

- One currency per organization; changing it relabels existing amounts without converting them.
- Members see their own quotations and invoices, and the opportunities they own or have an activity on; owners and admins see everything.
- Customer links work for anyone who has them. Cancelling a quotation stops it from being accepted.
- Payments are recorded by hand. Card payments and emailing invoices are not built in.
- Emailing links and real deployment were not exercised by the local checks.
