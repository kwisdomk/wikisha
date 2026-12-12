# Wikisha

**An agent-ready digital pharmacy.**

Wikisha explores how people and AI agents can interact with pharmacy services through a secure, accessible, and interoperable digital storefront.

Designed around the Kenyan healthcare context, Wikisha combines conventional e-commerce with agent-assisted shopping while preserving professional oversight.

## Intended capabilities

- Product discovery and search.
- AI-assisted shopping and checkout.
- Location-based fulfilment options.
- Pharmacist review for products requiring professional approval.
- Order management and stock verification.
- Human-controlled purchasing decisions.

## Two Everyday Journeys

Wikisha is designed around two fictional Nairobi customers:

- **Faith Chebet** (Westlands to Ruiru) manages her 64-year-old father's monthly blood pressure refill (Losartan/HCTZ 50/12.5 mg — 30 tablets, Amlodipine 5 mg — 30 tablets) plus plain Paracetamol 500 mg. She needs exact variant matching from look-alike packs, mandatory pharmacist approval, and collection at the Roysambu/Thika Road pickup point on her commute home (or counter handover).
- **Daniel Mutua** (Kilimani) is recovering at home from a stomach bug and wants everyday OTC essentials (ORS 10-sachet pack, 1 L bottled water, one pack of energy drink). He does not need a diagnosis or a pharmacist sign-off—just fast stock confirmation, Kilimani delivery eligibility, and checkout.

| | Faith | Daniel |
|---|---|---|
| Primary value | Accuracy and coordination | Speed and convenience |
| Prescription | Required | Not required |
| Professional review | Mandatory | Not required for selected items |
| Fulfilment | Pickup point on her commute (or counter) | Doorstep delivery if eligible |
| AI contribution | Complex variant matching and planning | Simplifying an everyday purchase |

Read the full walkthrough across all four interaction modes in [STORY.md](STORY.md).

## The Agentic Experience

Wikisha is designed for both humans and AI agents.

The intended experience supports direct shopping, a built-in assistant, a preferred compatible model (BYOK / BYOM), and compatible external agents. Full integration and independent agent validation remain in progress.

**AI assists. Customers decide. Pharmacists retain professional authority.**

## Design Principles

- **Safety:** AI does not replace professional medical judgement.
- **Interoperability:** Services are discoverable and accessible through open interfaces.
- **Accessibility:** A responsive, straightforward experience across devices.
- **Privacy:** Access to customer information is permission-bound.
- **Frugality:** Useful functionality without unnecessary computational or infrastructure complexity.

## Local setup

Run from the repository root with Node.js 24 or newer:

```bash
node server/local.mjs
```

Open [the database-backed storefront](http://127.0.0.1:8085/shop). The server creates `wikisha.sqlite` with the synthetic catalogue. Set `WIKISHA_DB` to use a different file and `WIKISHA_PORT` to change the port. Restarting keeps saved prices and stock.

The same-origin API exposes `GET /api/catalogue` (filters `query`, `category`, `classification`, `inStockOnly`), `GET /api/catalogue/product?id=...`, and `GET /api/catalogue/availability?id=...` (repeat `id` for multiple items). These are read-only endpoints. Checkout recalculates quotes and saves orders in SQLite. Regulated orders reserve stock when approved by staff. Repeated submissions with the same attempt ID return the original order. A local browser session cookie scopes order history. The static preview continues to use browser-local demo orders. Use fictional customer details for local testing.

### Local staff review

Set a local staff password of at least 12 characters and a reviewer name before starting the server:

```bash
WIKISHA_STAFF_REVIEWER="Demo Pharmacist" WIKISHA_STAFF_PASSWORD="choose-a-private-password" node server/local.mjs
```

Open `/staff/review/` and sign in with that password. This local-only prototype uses one configured staff identity and an eight-hour in-memory session. Approval reserves the full order for 24 hours. Rejection and expiration release reserved stock. Existing orders created before this change already had stock deducted, and retain that reservation until rejected or expired. General orders reserve stock when payment starts once payment is implemented. Use fictional customer details.


## Open Agentic Web

Wikisha is being developed for the Open Agentic Web Challenge, exploring how regulated commerce can participate in an interoperable, agent-accessible web without compromising human oversight.

## Project Status

Wikisha is a working local prototype using synthetic products and simulated pharmacy workflows. The frontend and SQLite-backed shopping flow are further along than the InnoDB and AI integrations. It is not a licensed pharmacy, medical advisory service, or live pharmaceutical retailer.

| Layer | Current status | What remains |
|---|---|---|
| **Frontend** | Storefront, search, product details, cart, checkout, order views, staff review, AI settings, and text pack tiles are built locally. | Complete backend and AI integration, responsive and accessibility verification, and visual polish. Product photos are not assigned. |
| **Backend** | SQLite-backed shopping and simulated review work locally. A separate InnoDB Business API has catalogue, order, stock reservation, and review code. | Complete integration, production-ready authentication and safeguards, prescription workflows, payment verification, and deployment. |
| **Database** | SQLite persists the local storefront catalogue and orders. InnoDB schemas, migrations, synthetic fixtures, and an import tool exist. | Consolidate the two paths, validate migration and integration, and establish recovery and operating procedures. |
| **AI layer** | Agent manifest, network files, browser runtime, tool definitions, BYOK settings, and read-only discovery components exist. | Verify a real provider and tool calls end to end, managed inference and fallback, an independent external agent, and public conformance. |

On 12 December 2026, **14 of 14 standard local tests passed**. In a disposable MariaDB run, **all three Business API integration tests passed** after updating the catalogue count for the added energy-drink variants. These checks do not establish that a real AI provider, public deployment, or payment processing works.

Faith's complete prescription-to-collection journey and Daniel's complete purchase-and-payment journey remain unverified end to end.

- Customer narrative: [STORY.md](STORY.md)
- Technical documentation: [docs/](docs/)
- License: Apache 2.0 ([LICENSE](LICENSE) / [NOTICE](NOTICE))

---

Built by KWAIX · Kenya
