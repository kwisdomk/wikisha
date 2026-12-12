# Wikisha

A pharmaceutical and over-the-counter (OTC) web storefront built for both human browsing and open AI agent interoperability.

> **Status:** Local SQLite catalogue API with a synthetic catalogue. Local checkout saves orders and updates stock in SQLite. Public deployment, production staff authentication, payment verification, and managed inference are pending.
> **Disclaimer:** Wikisha is a fictional Nairobi-based pharmacy prototype created for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It uses synthetic catalogue data and simulated professional review. M-Pesa Daraja sandbox integration is planned. It does not sell real medicines, process real prescriptions, diagnose conditions, or accept real payments.

## Overview

AI assistants have become capable, yet most everyday businesses remain disconnected from them. Customers still navigate unfamiliar storefronts, check stock manually, and complete transactions across separate tools. Wikisha tests practical AI interoperability on a real-world commerce domain (a pharmacy serving Nairobi and its environs) without replacing the conventional storefront or weakening business and safety controls.

### Four Interaction Modes

The target architecture gives all four modes the same backend API, inventory, cart, and order rules. Model capability never grants extra business permissions.

1. **Traditional shopping:** Standard search, browsing, cart, checkout, and order tracking with no AI required.
2. **Wikisha AI:** Built-in assistant backed by Wikisha-managed local inference (with a secured cloud fallback for availability). No customer API key required.
3. **Personal AI (BYOK / BYOM):** Optional model/provider configuration inside Wikisha's `AI settings` page. API keys remain isolated client-side.
4. **External AI:** Interaction from peer agentic websites or compatible external AI applications via [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) artifacts and, after core conformance, remote MCP/authorization.

Entering an API key on Wikisha configures the model inside the website's browser runtime. Connecting directly from an external AI application depends on that client supporting Open Agentic Web or remote tool integration.

### Core Design Rules

- The website stays fully usable with AI disabled.
- The backend owns pricing, stock, product classifications, fulfilment eligibility, order transitions, and payment verification.
- Regulated products require approval from qualified staff via an authenticated `/staff/review` workflow. AI never diagnoses, prescribes, or authorizes dispensing.
- Unsupported fulfilment requests return structured validation errors (for example, `DELIVERY_OUT_OF_COVERAGE`) with supported alternatives.

## Repository Layout

```text
.
├── README.md
├── LICENSE
├── NOTICE
├── .gitignore
├── docs/
│   ├── README.md
│   ├── project-brief.md
│   ├── architecture-blueprint.md
│   ├── build-plan.md
│   └── assets/
│       └── devpost-requirements.png
├── references/
│   └── open-agentic-web-official-rules-2026-12-06.txt
├── server/                       # Local SQLite catalogue API and storefront server
└── site/
    ├── index.html, ui.js, app.js   # Storefront and browser-local demo state
    ├── agent-manifest.json, wikisha.network.json
    ├── bridge/                     # Public catalogue and fulfilment reads
    ├── runtime/                    # Pinned Open Agentic Web browser runtime
    ├── staff/review/                # Separate read-only staff preview
    └── tests/
```

## Documentation

- [Project brief](docs/project-brief.md): Scope, four interaction modes, product categories, 12-page structure, Nairobi fulfilment model, visual tokens, and Kenyan regulatory leads.
- [Architecture blueprint](docs/architecture-blueprint.md): System diagram, data ownership, 11-entity model, Open Agentic Web conformance, 13 candidate tools, inference boundaries, and evaluation metrics.
- [Build plan](docs/build-plan.md): Priority tiers (P0/P1/P2), conformance-first 5-week schedule, local setup and reference check commands, test matrix, and competition deliverables.

## Local Setup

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

### Business API development

A separate Fastify/MySQL-compatible catalogue service is available for local integration work. It does not yet replace the SQLite-backed shopping, checkout, or review workflows.

Create a dedicated MySQL or MariaDB database and least-privilege account, then install dependencies and start the service with the corresponding connection settings:

```bash
pnpm install --frozen-lockfile
WIKISHA_MYSQL_HOST=127.0.0.1 WIKISHA_MYSQL_USER=wikisha WIKISHA_MYSQL_DATABASE=wikisha node server/business/start.mjs
```

Set `WIKISHA_MYSQL_PASSWORD` in the environment when required. For a local Unix socket, set `WIKISHA_MYSQL_SOCKET` instead of the host. The server listens on localhost port 8086 by default. Startup applies pending migrations and inserts missing synthetic products without replacing existing prices or inventory.

On ATHENA, the isolated development instance uses `/home/kwaix/Documents/ChatGPT/wikisha/mysql-data`. It is started manually with networking disabled and authenticates the `kwaix` system account over its private socket. Once that instance is running, use:

```bash
WIKISHA_MYSQL_SOCKET=/home/kwaix/Documents/ChatGPT/wikisha/mysql-data/mysql.sock WIKISHA_MYSQL_USER=kwaix node server/business/start.mjs
```

The service exposes the existing catalogue read routes. The POS adapter's reservation methods are server-side only. Controlled products are synthetic placeholders and require additional policy enforcement before connecting this service to checkout.

```bash
node --test server/business/business.test.mjs
```

Run this integration test only against a disposable database, as it exercises stock commits.

### Static conformance preview

For a fresh checkout, fetch the upstream reference at the commit listed in [NOTICE](NOTICE):

```bash
git clone https://github.com/cognizant-ai-labs/agentic-web.git references/agentic-web
git -C references/agentic-web checkout --detach e56bedda9e6bd6df64532303e0faa45bf86a460e
```

```bash
node references/agentic-web/skills/agentify-website/scripts/serve_site.mjs site --port 8083
```

Open [the local storefront](http://127.0.0.1:8083/) and navigate through its links. The upstream server serves files directly, so use `/#/shop` or `/#/product/<id>` when opening a local route from a fresh tab. The candidate Cloudflare Pages deployment serves `site/` at the domain root and uses its History API fallback for direct URLs.

Run the tests and generated-file check in another terminal:

```bash
node site/tests/wikisha.test.mjs
node --test server/catalogue.test.mjs server/orders.test.mjs
node references/agentic-web/skills/agentify-website/scripts/build_network.mjs site/wikisha.hocon --manifest site/agent-manifest.json --check
node references/agentic-web/skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8083/wikisha --origin http://localhost:8082
```

Manual shopping needs no API key. If you configure a personal model in **Ask AI**, your provider receives your messages and the storefront data read by the assistant. Use synthetic inputs in this prototype. The local peer network exposes public catalogue, availability, services, and fulfilment reads via its action bridge.

## License

Licensed under the [Apache License 2.0](LICENSE) (see [NOTICE](NOTICE)). Upstream tools and references remain under their respective licenses.
