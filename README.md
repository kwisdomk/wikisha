# Wikisha

A pharmaceutical and over-the-counter (OTC) web storefront built for both human browsing and open AI agent interoperability.

> **Status:** Pre-implementation. Public deployment to `wikisha.kwaix.dev` is pending.
> **Disclaimer:** Wikisha is a fictional Nairobi-based pharmacy prototype created for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It uses synthetic catalogue data, simulated professional review, and M-Pesa Daraja sandbox payments. It does not sell real medicines, process real prescriptions, diagnose conditions, or accept real payments.

## Overview

AI assistants have become capable, yet most everyday businesses remain disconnected from them. Customers still navigate unfamiliar storefronts, check stock manually, and complete transactions across separate tools. Wikisha tests practical AI interoperability on a real-world commerce domain (a pharmacy serving Nairobi and its environs) without replacing the conventional storefront or weakening business and safety controls.

### Four Interaction Modes

All four modes share the same backend API, inventory, cart, and order rules. Model capability never grants extra business permissions.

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
└── references/
    └── open-agentic-web-official-rules-2026-12-06.txt
```

## Documentation

- [Project brief](docs/project-brief.md): Scope, four interaction modes, product categories, 12-page structure, Nairobi fulfilment model, visual tokens, and Kenyan regulatory leads.
- [Architecture blueprint](docs/architecture-blueprint.md): System diagram, data ownership, 11-entity model, Open Agentic Web conformance, 13 candidate tools, inference boundaries, and evaluation metrics.
- [Build plan](docs/build-plan.md): Priority tiers (P0/P1/P2), conformance-first 5-week schedule, local setup and reference check commands, test matrix, and competition deliverables.

## Local Setup

Clone and pin the upstream Open Agentic Web reference repository before starting implementation (`references/agentic-web/` is ignored in `.gitignore` to keep upstream history separate):

```bash
git clone https://github.com/cognizant-ai-labs/agentic-web.git references/agentic-web
node --version   # Reference scripts require Node.js 22+
ollama list
git -C references/agentic-web rev-parse HEAD
```

## License

Licensed under the [Apache License 2.0](LICENSE) (see [NOTICE](NOTICE)). Upstream tools and references remain under their respective licenses.
