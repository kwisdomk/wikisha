# Wikisha Project Brief

**Updated:** 2026-12-06 | **Status:** Pre-implementation

> **Superseded in part:** [product-brief.md](product-brief.md) (v0.5.1, 12 Dec 2026) is the current direction and takes precedence where the two conflict.

## 1. Project Identity

| Property | Value |
|---|---|
| Product | Wikisha |
| Planned domain | `wikisha.kwaix.dev` (not yet deployed) |
| Repository | https://github.com/kwisdomk/wikisha |
| Owner | Wisdom Kinoti (KWAIX) |
| License | Apache-2.0 |
| Business context | Fictional Nairobi-based pharmacy (synthetic data) |
| Service area | Nairobi and supported environs |
| Platform | Responsive desktop and mobile web application |
| Competition | Cognizant Open Agentic Web Challenge |
| Devpost project | https://devpost.com/software/bizarrebazaar (initial slug; will be updated to Wikisha once built) |

Wikisha is designed as an Apache-2.0 open-source KWAIX foundation that can later be adapted for commercial deployments through customization, integrations, and managed services.

## 2. Problem Statement

AI assistants are increasingly capable, yet most everyday businesses remain disconnected from them. Customers still search websites manually, navigate unfamiliar interfaces, call or message outlets to confirm stock, and complete orders across disconnected platforms.

The goal is to make everyday healthcare and over-the-counter (OTC) pharmaceutical shopping accessible from a customer's preferred AI through open interoperability, while preserving normal non-AI shopping, deterministic business rules, and professional clinical oversight.

Wikisha does not claim to solve national medicine shortages, pricing barriers, or counterfeit distribution. Its focus is reliable product/stock access and governed commerce for a participating outlet.

## 3. Interaction Model

Wikisha exposes four interaction modes on top of one authoritative backend:

| Mode | Description | Inference responsibility |
|---|---|---|
| 01. Traditional shopping | Standard search, browsing, cart, checkout, and order tracking. | None |
| 02. Wikisha AI | Built-in assistant powered by Wikisha-managed local models (with a secured cloud fallback for uptime). No customer API key required. | Wikisha |
| 03. Personal AI (BYOK/BYOM) | Customer configures a compatible model or provider inside `AI settings` to power Wikisha's browser agent interface. | Customer |
| 04. External AI | Peer agentic websites or compatible external AI apps connect via Open Agentic Web artifacts and, after core conformance, remote MCP/authorization. | External provider or customer |

### Capability Comparison

| Capability | Traditional (01) | Wikisha AI (02) | Personal AI (03) | External AI (04) |
|---|---|---|---|---|
| Browse products | Yes | Yes | Yes | Yes |
| Search | Keyword / filter | Natural language | Natural language | Natural language |
| Manage cart | Yes | Yes | Yes | Authorized |
| Check fulfilment | Yes | Yes | Yes | Supported |
| Checkout | Yes | Yes | Yes | Authorized |
| Track orders | Yes | Yes | Yes | Authorized |
| Multimodal | Standard UI | Model-dependent | Model-dependent | Client-dependent |
| API key required | No | No | Where applicable | Client-dependent |

Peer website composition and remote MCP belong under Mode 04 as interoperability mechanisms rather than separate modes. Supplying an API key in Mode 03 enables that model inside Wikisha's browser runtime; connecting directly from an external AI application requires that external client to support the relevant agent or tool protocol.

## 4. Product and Service Scope

The prototype uses fictional pharmacy details and synthetic catalogue data across six categories:

| Category | Scope |
|---|---|
| Human pharmaceuticals | OTC and regulated medicines, subject to classification rules |
| Veterinary and agrovet | Animal health products under separate veterinary rules |
| Personal care | Hygiene and everyday healthcare items |
| Supplements | Selected nutritional and wellness products |
| Refreshments | Water and beverages |
| Services | Defined pharmaceutical and veterinary services offered by the outlet |

Customers can discover products, verify stock, build carts, pay, choose fulfilment, track handover, and request support. AI facilitates access to services and never diagnoses, prescribes, or authorizes dispensing.

## 5. Website Structure and Visual Direction

| Page | Purpose |
|---|---|
| Home | Featured catalogue, categories, services, and store overview |
| Shop | Search, sorting, filtering, and stock visibility |
| Product details | Verified product details, classification, pricing, and eligibility |
| Services | Available pharmacy and veterinary services |
| Cart | Shared cart state, quantities, and server-calculated totals |
| Checkout | Location check, fulfilment selection, review status, and payment |
| Orders | Order history, status, and handover tracking |
| Account | Customer session and preferences |
| AI settings | Default AI, BYOK/BYOM configuration, and external connections |
| About | Fictional outlet info, operating hours, and contact details |
| Support | Customer help form and professional escalation |
| Staff review (`/staff/review`) | Authenticated workspace for qualified staff to approve or reject regulated items |

AI controls stay accessible on relevant pages without crowding the storefront.

### Visual Direction

Clean, minimal layout using muted lavender surfaces, black controls, crisp typography, and a deep green accent. Final tokens remain subject to contrast and accessibility checks. All public assets must be original or properly licensed.

| Token | Hex |
|---|---|
| Lavender | `#D2CEE8` |
| Soft surface | `#E6E3F2` |
| Primary | `#161616` |
| Contrast | `#FFFFFF` |
| Accent | `#205440` |

## 6. Fulfilment Model

Wikisha handles fulfilment across Nairobi and supported environs until confirmed customer handover:

1. **Store collection:** Direct counter pickup at the pharmacy.
2. **Pickup points:** Collection from supported Nairobi pickup locations for an applicable fee.
3. **Doorstep delivery:** Premium delivery within limited Nairobi zones (unrestricted long-distance delivery is out of scope).

Given a customer location and cart, the backend evaluates eligibility by product classification, supported routes, pickup-point availability, capacity, and distance, returning authoritative fees, estimated readiness, and instructions. Affiliated trustees are coordinated internally while preserving any legally required partner disclosures.

Unsupported locations or ineligible items return a structured validation error rather than failing silently:

```json
{
  "available": false,
  "error": {
    "code": "DELIVERY_OUT_OF_COVERAGE",
    "message": "Delivery is unavailable at this location."
  },
  "alternatives": ["store_collection"]
}
```

Both the storefront UI and AI agents consume this same contract. No AI model can override geographical or product restrictions.

## 7. Target Customer Journeys

**Journey A (Website-first):** A visitor browses Wikisha normally, struggles to find a specific product, opens the AI assistant (default or BYOK), searches the authoritative catalogue, builds a cart, confirms pricing and fulfilment, pays via M-Pesa Daraja sandbox, and tracks handover.

**Journey B (AI-first):** A customer asks a compatible external AI or peer agentic website about everyday medical supplies. The client discovers Wikisha, reads permitted public catalogue/availability data, and for protected actions directs the customer to authorize access through Wikisha before confirming checkout and tracking status.

## 8. Scope Boundaries and Requirements

### Scope Control

| Decision | Items |
|---|---|
| Keep | Functional storefront, four interaction modes, local inference + BYOK, Open Agentic Web + applicable MCP, sandbox payments, collection + limited delivery, staff review, real evaluation metrics |
| Phased | Multimodal inputs (voice/image), Kiswahili and Sheng support |
| Optional | WhatsApp/USSD channels, A2A, NANDA discovery |
| Drop | Market projections, adoption stats, inference cost dashboards, full pharmacy ERP, unrestricted long-distance delivery |

### Requirements Baseline (`REQ-001` to `REQ-021`)

| ID | Requirement | Priority |
|---|---|---|
| REQ-001 | Fully usable non-AI storefront (Mode 01) | P0 |
| REQ-002 | Human OTC and regulated pharmaceutical catalogue with classification rules | P0 |
| REQ-003 | Veterinary and agrovet catalogue with separate rules | P0 |
| REQ-004 | Personal care, supplements, refreshments, and defined services | P0 |
| REQ-005 | Authoritative server-side catalogue, pricing, and inventory | P0 |
| REQ-006 | Cart, quotation, durable order lifecycle, and handover tracking | P0 |
| REQ-007 | Enforced staff review (`/staff/review`) for regulated products | P0 |
| REQ-008 | M-Pesa Daraja sandbox with verified payment state | P1 |
| REQ-009 | Location/product-aware fulfilment (collection, pickup points, limited delivery) with structured errors | P1 |
| REQ-010 | Open Agentic Web conformance (public manifest, network JSON, browser runtime) | P0 |
| REQ-011 | Built-in Wikisha AI (Mode 02) with no customer API key required | P0 |
| REQ-012 | Optional BYOK / BYOM model configuration (Mode 03) | P1 |
| REQ-013 | External AI interaction and independent peer-site demo (Mode 04) | P1 |
| REQ-014 | Clear fictional business identity during prototype; verifiable licence provenance only for real partners | P1 |
| REQ-015 | Server-side authorization, privacy, audit logging, and security controls | P0 |
| REQ-016 | Remote MCP connectivity and external authorization after core conformance | P1 |
| REQ-017 | Multimodal interaction (text first; voice/image later) | P2 |
| REQ-018 | English baseline; Kiswahili and Sheng tested when implemented | P2 |
| REQ-019 | Configurable Nairobi zones, store hours, fulfilment rules, and policies | P0 |
| REQ-020 | Reproducible evaluation harness and observable tool execution traces | P0 |
| REQ-021 | Local Ollama inference for development and model benchmarking | P0 |

## 9. Regulatory and Market Context (Kenya)

Any real pharmaceutical deployment outside this fictional prototype requires formal validation against Kenyan regulators:

| Authority / Resource | Scope |
|---|---|
| [Pharmacy and Poisons Board (PPB)](https://web.pharmacyboardkenya.org/) | Human medicines, licensed premises, internet pharmacy guidelines |
| [PPB Facilities Register](https://practice.pharmacyboardkenya.org/LicenseStatus?ftype=retail&register=facilities) / [Products Register](https://prims.pharmacyboardkenya.org/pharma_register_public/) | Facility and product registration verification leads |
| [Veterinary Medicines Directorate (VMD)](https://www.vmd.go.ke/) | Veterinary medicines and retail outlet regulation |
| [VMD Registered Medicines](https://www.vmd.go.ke/all-registered-medicines) / [Retailers](https://www.vmd.go.ke/retailers) | Veterinary verification leads |
| [ODPC](https://www.odpc.go.ke/) / [Data Protection Act](https://kenyalaw.org/akn/ke/act/2019/24/eng@2022-12-31) | Sensitive health and customer data obligations |
| [CBK](https://www.centralbank.go.ke/) / [Safaricom Daraja](https://developer.safaricom.co.ke/) | Payment oversight and M-Pesa API integration |

Existing Kenyan digital pharmacy and agrovet reference points include [MYDAWA](https://mydawa.com/), [Goodlife](https://www.goodlife.co.ke/), Zendawa, and [Kihysoco](https://kihysoco.com/). These are market reference points, not a completed competitive audit.

## 10. Open Decisions

- Final backend/frontend stack (Cloudflare Pages, Workers, and D1 are the current hosting candidates).
- Public hosting setup and rate limits for Mode 02 inference (local-first plus secured cloud availability fallback).
- Exact Nairobi delivery zone definitions and flat fee table.
- Specific external AI clients tested for Mode 04 beyond the independent peer website.
