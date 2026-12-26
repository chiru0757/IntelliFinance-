# IntelliFinance

[Open the live demo](https://intellifinance-kc.glassygoose4096.chatgpt.site)

IntelliFinance is a student project for exploring how a loan moves from application review to repayment and collections. It uses fictional records. Use sample documents only and keep real borrower information out of the demo.

## Try a repayment

1. Choose the Admin demo and open Collections.
2. Select a loan with two overdue instalments. Note the overdue balance and outstanding principal.
3. Record one full instalment. The overdue balance falls by the receipt amount, while principal falls by the amount left after interest.
4. Check the remaining instalment in Collections and inspect the receipt in Finance.

## Features

- Customer profiles, applications, document review and OCR
- Instalment schedules, partial receipts, settlements and follow-up tasks
- Branch analytics, alerts, scenario estimates and downloadable reports
- Browser-local practice roles and optional cloud accounts with a linked customer portal

## Run locally

From the project root with Python 3 installed, run:

    python -m http.server 8000 --bind 127.0.0.1 --directory public

Open http://127.0.0.1:8000 and use the browser demo. This static server does not provide the cloud account API.

## Build the backend

With Node.js 22 or later, run:

    node build.mjs
    node scripts/validate-artifact.mjs

The build bundles public assets into an ES module Worker under dist/server. The validation script checks its fetch export. Cloud accounts require a Worker runtime with a D1 database bound as DB. Apply drizzle/0000_accounts.sql to an empty database before first use. Configure your own hosting project. No live database or hosting credentials are distributed.

## Source

- public/ contains the interface, financial model, reports and bundled dependencies.
- worker/ contains the API and static file handler.
- drizzle/ contains the database schema.
- public/lib/ includes third-party notices and map attribution.

This educational prototype does not transfer funds or make lending decisions.
