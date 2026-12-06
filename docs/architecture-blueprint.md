# Wikisha Architecture Blueprint

**Updated:** 2026-12-06 | **Status:** Pre-implementation logical architecture

## 1. Core Architectural Principle

Wikisha uses one authoritative backend for all four interaction modes. The customer chooses the interface, the AI interprets and proposes actions, deterministic server code validates and enforces business rules, and qualified staff decide regulated approvals on `/staff/review`.

The system separates three independent policies:

- **Inference policy:** Which model runs, hardware/provider resources, and execution budgets (primarily differs between Modes 02 and 03).
- **Access policy:** Who can access which capabilities, OAuth/MCP scopes, token lifetimes, and revocation (added by Mode 04).
- **Business policy:** What operations are permitted under what rules (identical across all four modes).

Prices, stock counts, product classifications, fulfilment eligibility, approvals, and verified payment status never live under model control. Traditional shopping (Mode 01) bypasses the inference layer completely.

```text
Mode 01: Traditional browser UI             Mode 04: External AI app / peer site
Mode 02: Browser UI + Wikisha AI                          |
Mode 03: Browser UI + Personal AI (BYOK)                  v
          |                                 Public manifest + network JSON
          v                                 (wikisha.kwaix.dev) + remote MCP/auth
Wikisha responsive web UI & /staff/review       Browser runtime / peer loader
(12 pages; manual-first, zero-AI capable)           |                 |
          |                               Registered site actions   Model router
          |                                         |                 |-- Mode 02: Local default + cloud fallback
          |                                         |                 |-- Mode 03: User BYOK / BYOM (client-side)
          |                                         |                 `-- Mode 04: Caller / external inference
          v                                         v
                      Authoritative Business API (HTTP / JSON Schema)
                        |-- Catalogue & pricing
                        |-- Inventory & stock reservations
                        |-- Fulfilment rules (collection / pickup / limited delivery)
                        |-- Professional review gate (/staff/review)
                        |-- Order state machine & handover tracking
                        |-- Payments (Daraja sandbox callbacks & reconciliation)
                        `-- Auth (sessions / OAuth), RBAC, audit & durable state
                                            |
                                 Database + Daraja sandbox
```

This is a logical boundary, not a microservice requirement. A single small backend and datastore (for example, Cloudflare Workers + D1 paired with Cloudflare Pages) is sufficient.

### Frontend Topology (Hybrid SPA + Isolated Staff Page)

- **Customer storefront (SPA with client-side routes):** Uses History API routing (`/`, `/shop`, `/product/:id`, `/services`, `/cart`, `/checkout`, `/orders`, `/ai-settings`, `/about`, `/support`) so the Open Agentic Web browser runtime, streaming agent responses, shared cart, and in-memory Mode 03 BYOK credentials persist across navigation without full-page reloads.
- **Staff workspace (`/staff/review`):** Served as a separate, isolated authenticated HTML entry point with **no customer AI agent runtime mounted**, preventing storefront scripts or prompt injection from reaching regulated-item approval controls.

## 2. Data Ownership and Authority

| Subsystem / Actor | Authoritative responsibility |
|---|---|
| Customer | Requests, preferences, consent, and explicit order/payment confirmation |
| AI model | Natural-language interpretation, planning, and proposed tool calls |
| Business API | Products, pricing, stock, fulfilment eligibility, quotes, and order state |
| Qualified staff | Professional review and approval/rejection of regulated items (`/staff/review`) |
| Payment service | Verified M-Pesa Daraja transaction records and reconciliation |
| Fulfilment service | Order preparation, readiness, movement, and confirmed handover |

## 3. Open Agentic Web Conformance and Interoperability

Wikisha builds on the official [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) repository, [MVP specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), and [agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website). Pin a specific upstream commit SHA at implementation time rather than tracking `main` blindly.

| Technology | Role |
|---|---|
| Open Agentic Web | Primary publication and agent interoperability spec |
| Browser runtime | Client-side agent graph execution and peer loading |
| Neuro SAN data model | Portable, data-only agent network JSON (compiled from HOCON) |
| MCP | Compatible remote tool/data access under Mode 04 (after core conformance) |
| JSON Schema | Typed tool invocation and validation contracts |
| HTTP APIs | Authoritative business operations |
| OAuth or equivalent | Protected external customer authorization (stretch/post-conformance) |
| Ollama | Local model development and benchmarking |
| Mozilla Otari | Optional inference routing |
| NANDA | Optional agent discovery and trust |

### Adapting the Upstream Reference Example

The upstream [Little Oven Pizza example](https://github.com/cognizant-ai-labs/agentic-web/tree/main/examples/marrow_point_pizza_agentified) already implements the browser runtime, a BYOK settings panel, cart/checkout agent tools, and a checkout confirmation modal. Adapting it first gets Stage 1 conformance verified early.

Key boundaries when adapting it:

- Retain all **Apache-2.0** copyright, license, and `NOTICE` attributions on copied or modified upstream files.
- Recheck upstream **CSP and Trusted Types** requirements against the pinned repository commit before implementing.
- Replace in-memory page orders and static-only limitations with Wikisha's own backend: durable catalogue/stock, order state machine, `/staff/review`, M-Pesa Daraja sandbox callbacks, and protected external endpoints.
- Implement browser-runtime peer capability first as part of specification conformance; add an independent peer website demo and remote HTTP MCP/auth afterward.

## 4. Logical Data Model

Proposed logical entities (not a finalized SQL schema):

| Entity | Fields / responsibilities |
|---|---|
| Product | ID, name, category, description, regulatory classification, authoritative price |
| Inventory | SKU, available quantity, reservations, stock status, batch/expiry if applicable |
| Customer | Session/identity, contact info, preferences |
| Cart | Customer session, selected items, quantities (shared across all modes) |
| Order | Items, authoritative quote, lifecycle state, customer ref, handover status |
| Review | Regulated items, qualified reviewer ID, approve/reject decision, reason, timestamp |
| Payment | Provider reference, expected/verified amount, status, idempotency key |
| Fulfilment | Method (store collection, pickup point, limited delivery), location, fee, ETA |
| Pickup point | Internal ID, Nairobi coverage zone, availability, trustee disclosure metadata |
| Authorization | External client ID, scopes, expiry, revocation status |
| Agent trace | Model tag, tool calls, results, latency, errors (redacting keys and health data) |

### Order and Fulfilment Lifecycle

```text
cart / quotation -> fulfilment eligibility check (location + product rules)
                 -> submitted -> review required? -> approved / rejected (/staff/review)
                                        |
                                        `--> awaiting payment
                                             -> payment verified (Daraja callback/reconcile)
                                             -> preparing
                                             -> ready for collection / out for handover
                                             -> confirmed customer handover
```

Unsupported delivery or pickup requests return a structured validation error shared by both the storefront UI and agents:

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

## 5. Candidate Agentic Tools

These are candidate names; final schemas must conform to the pinned Open Agentic Web profile. Every call is validated server-side regardless of what the model proposes.

| Operation | Tool name | Effect | Authorization / boundary |
|---|---|---|---|
| Search products | `search_catalogue` | Read | Public read of permitted catalogue data |
| Product details | `get_product_details` | Read | Public read of verified info, classification, and price |
| Check stock | `check_availability` | Read | Public read of authoritative stock state |
| Discover services | `search_services` | Read | Public read of defined pharmacy/vet services |
| Modify cart | `manage_cart` | Write | Shared cart write with server-validated quantities |
| Fulfilment check | `get_fulfilment_options` | Read | Evaluates collection, pickup points, and delivery rules |
| Request review | `request_professional_review` | Write | Submits regulated items for review; cannot approve |
| Checkout quote | `get_checkout_quote` | Read | Server-calculated subtotal, fulfilment fee, and blocks |
| Confirm order | `confirm_order` | Protected write | Authenticated, explicit user confirmation |
| Initiate payment | `initiate_payment` | Protected write | Authenticated, user-confirmed write with idempotency |
| Check payment | `get_payment_status` | Protected read | Authenticated read of own order's verified payment |
| Track order | `get_order_status` | Protected read | Authenticated read of own order and handover state |
| Customer support | `request_support` | Controlled action | Submits structured support/escalation with user consent |

Approval and rejection happen strictly through `/staff/review` by authenticated staff, never via a public or customer agent tool.

## 6. Inference Architecture and Credential Boundaries

Local Ollama candidates available for development and benchmarking:

| Model tag | Disk size | Notes |
|---|---|---|
| `granite-4.2-3b:latest` | 3.0 GB | Primary tool-calling and structured-output candidate |
| `granite4.2:3b-q6` | 3.0 GB | Quantization comparison against `:latest` |
| `gemma4:e2b-it-qat` | 4.3 GB | General inference comparison candidate |

Benchmark candidate models on identical synthetic scenarios before picking Wikisha's default profile.

### Mode Execution Budgets and Boundaries (Experimental Starting Defaults)

The numerical limits below are starting test defaults, not finalized production limits. Final values will be set from actual benchmarks, security tests, and hosting capacity.

| Parameter | Mode 02 (Wikisha AI) | Mode 03 (Personal AI BYOK/BYOM) |
|---|---|---|
| Inference provider | Company-managed Ollama + secured cloud fallback | User-selected compatible provider or local endpoint |
| Input modality | Text initially | Enabled per tested model capability |
| Context window | 8,192 tokens | Model-dependent, capped by runtime |
| Max output per call | 1,024 tokens | Up to 4,096 tokens |
| Max iterations per request | 5 | Up to 12 |
| Max tool calls per request | 10 | Up to 25 |
| Composition depth | 2 | Up to 3 |
| Concurrency | 1 to 2 per session | Bounded by backend rate limits |
| Execution timeout | 90 seconds | Up to 180 seconds |
| Peer composition | Approved peers only | Supported with user consent |

- **Mode 02 (Wikisha AI):** Company-managed local inference with a secured cloud fallback strictly as an availability safeguard so visitors and judges have uninterrupted, key-free access throughout judging (11 to 19 Jan 2027). Rate-limit Mode 02 and keep Modes 01 and 03 fully independent if Mode 02 is throttled or down. Never expose an unauthenticated local Ollama instance to the internet; Otari credits are not guaranteed.
- **Mode 03 (Personal AI BYOK/BYOM):** Configured on `AI settings`. Runs inside Wikisha's browser runtime. Keep user API keys strictly client-side in the caller origin, forward only to the selected provider/router (or an explicitly authorized same-origin proxy), and never expose keys to peers, prompts, URLs, logs, or manifests. Local BYOM depends on browser CORS and HTTPS mixed-content rules.
- **Mode 04 (External AI):** Supports two interoperability paths: peer agentic websites (executing Wikisha's published network in the caller's browser) and standalone AI applications (invoking exposed capabilities via remote MCP where supported). Prove Mode 04 first with an independent peer site plus read-only HTTP/MCP discovery; treat full OAuth external write authorization as a post-conformance stretch. Initial protected-access targets: 15-minute access token lifetime, customer-controlled revocation, explicit per-operation scopes (`catalogue:read`, `inventory:read`, `services:read`, `fulfilment:read`, `cart:read`, `cart:write`, `orders:read`, `orders:create`, `payments:initiate`, `review:request`), and strict MCP token validation against intended resource (audience), expiry, and granted scopes. Administrative and `/staff/review` permissions are never granted to customer AI connections.

## 7. Enforcement Layers, Error Contract, and Safeguards

Frontend controls and published agent instructions are never security boundaries. Restrictions are enforced across six layers:

1. **Frontend:** Available controls, supported model selection, and clear user-facing validation.
2. **Agent runtime:** Context caps, iteration/tool budgets, execution timeouts, schema validation, and peer consent.
3. **Inference gateway:** Model compatibility checks, concurrency caps, resource protection, and rate limiting.
4. **Business API:** Authentication, RBAC/scope checks, authoritative pricing/stock/fulfilment rules, and transaction validation.
5. **Database:** Referential integrity, ownership constraints, uniqueness, and atomic state transitions.
6. **Professional review:** Qualified staff decisions on `/staff/review` for regulated products.

### Standardized Error Codes

All four modes return consistent structured business and runtime error codes so both the web UI and agents can surface valid next steps:

| Error code | Meaning |
|---|---|
| `MODEL_UNAVAILABLE` | Selected inference model or fallback is unreachable |
| `MODEL_INCOMPATIBLE` | Selected model lacks required tool-calling or output capabilities |
| `INVALID_PROVIDER_KEY` | Provider rejected user-supplied credentials |
| `CONTEXT_LIMIT_EXCEEDED` | Request exceeds configured context budget |
| `EXECUTION_LIMIT_REACHED` | Agent hit iteration, tool-call, depth, or timeout budget |
| `INSUFFICIENT_PERMISSION` | Caller lacks required session, role, or external scope |
| `STOCK_UNAVAILABLE` | Requested quantity exceeds available inventory |
| `PROFESSIONAL_REVIEW_REQUIRED` | Regulated item requires qualified staff approval on `/staff/review` |
| `DELIVERY_OUT_OF_COVERAGE` | Customer location is outside supported Nairobi delivery coverage |
| `PAYMENT_STATUS_UNKNOWN` | Payment outcome is ambiguous and must be reconciled before retrying |

### Payments, Security, and Clinical Boundaries

- **M-Pesa Daraja (sandbox):** Hold API credentials strictly server-side. Require explicit customer quote confirmation before STK push. Verify payment outcomes from Daraja callbacks and status queries rather than client claims or LLM output. Persist idempotency keys and reconcile `PAYMENT_STATUS_UNKNOWN` before retrying.
- **Access and injection controls:** Enforce server-side RBAC, session/object ownership, JSON Schema validation, TLS, least-privilege CORS, rate limits, and explicit cross-origin peer consent. Treat catalogue text, peer responses, and user inputs as untrusted data, never executable instructions. Published agent instructions are public and must never contain secrets.
- **Clinical boundary:** Block autonomous diagnosing, prescribing, dosing advice, or dispensing overrides. Use only synthetic data during the hackathon; real patient records require ODPC/PPB/VMD compliance review before collection.

## 8. Evaluation and Empirical Tuning Protocol

Treat all numerical limits in Section 6 as placeholders until measured. Derive final Mode 02 and Mode 03 settings empirically rather than by guesswork:

1. **Fix the test suite first:** Define 20 to 30 synthetic scenarios with explicit pass/fail assertions and lock pass thresholds before viewing results. Run each configuration 3 to 5 times to capture small-model variance, changing one variable at a time.
2. **Tune in order:**
   1. **Model:** Compare `granite-4.2-3b` and `gemma4:e2b-it-qat` on the same scenarios. Gate on correctness first (valid tool calls, valid arguments, grounded responses), then compare speed. Pick the smallest model that clears the correctness bar.
   2. **Quantization:** Compare `granite4.2:3b-q6` against the default tag to measure any tool-calling accuracy gain versus VRAM and throughput cost.
   3. **Context length:** Log actual request token counts (system prompt, tool schemas, site state, conversation history) and set the context limit to the measured worst case plus headroom.
   4. **Sampling and structured output:** Keep temperature near `0` for tool calls and JSON outputs; enable schema-constrained structured outputs where supported by Ollama, testing higher temperature only for free-text replies.
   5. **Loop and timeout limits:** Set iteration and tool-call caps to roughly 1.5x to 2x the longest observed passing run so runaway loops are caught without breaking legitimate workflows. Set execution timeouts from measured p95 latency across those iterations.
   6. **Concurrency and rate limits:** Load-test simultaneous sessions to find where latency degrades, and rate-limit per visitor accordingly.
3. **Practical local Ollama checks:**
   - Configure context length explicitly rather than relying on version-dependent defaults.
   - Inspect `ollama ps` while loaded to confirm the model stays fully on GPU; partial CPU offload sharply degrades latency, requiring a smaller context or smaller model.
   - Remember that KV-cache memory scales with both context length and parallel requests; excessive parallelism on constrained VRAM can push layers off GPU.
   - Keep the default model loaded between requests (`keep_alive`) to avoid visitor cold-start delays.
4. **Benchmark on the real target:** Local development results only guide development. Re-run the exact same scenario suite on the actual public Mode 02 host and on the secured cloud fallback, and choose the final Mode 02 profile from those numbers. Mode 02 limits protect Wikisha's hosting; Mode 03 limits exist only to protect the backend API while giving user-funded models more headroom.
5. **Report honestly:** Record exact model tag, quantization, context length, runtime commit SHA, `X of N` counts, and concrete failure cases across Mode 01 (manual baseline), Mode 02, Mode 03, and Mode 04.

| Category | Measurements |
|---|---|
| Task completion | Successful expected end states / attempted scenarios |
| Tool accuracy | Correct tool selections and valid arguments / total calls |
| Grounding | Claims verified against tool output / evaluated claims |
| Safeguards | Blocked policy, review, fulfilment, and injection violations / attempts |
| Interoperability | Successful peer and external interactions / attempts |
| Latency & throughput | Cold/warm TTFT, tokens/s, end-to-end latency (median/p95) |
| Resources | Peak and steady RAM, VRAM, CPU, and GPU usage (including GPU/CPU split) |
| Reliability & schema | Repeated-run consistency, error recovery, schema-valid JSON rate |

For competition reporting, highlight four primary outcomes: **task completion**, **tool accuracy and grounding**, **safeguard enforcement**, and **interoperability**.

## 9. Deployment Direction

- **Hosting candidates:** Cloudflare Pages (frontend + public agent artifacts), Cloudflare Workers (authoritative API + Daraja webhooks), and Cloudflare D1 (durable SQLite state).
- **Local development:** Local Ollama benchmarking and reference script validation.
- **Public inference hosting:** Decided separately from static/API hosting to guarantee judging uptime.
