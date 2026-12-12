# Wikisha Build and Submission Plan

**Updated:** 2026-12-12 | **Status:** Week 1 local conformance verified | **Repository:** https://github.com/kwisdomk/wikisha (Apache-2.0)

## 0. Direction Update (Brief v0.5.1, 12 Dec)

[product-brief.md](product-brief.md) is now the target. The schedule below stays as it is. These are the deltas to fold in as each week's work happens, not rewrites up front:

- **Catalogue:** grow from ~20 to 30–50 items tagged with one of four classes (`general`, `pharmacist_supervised`, `prescription_only`, `controlled`). Include the test cases: look-alike names, an out-of-stock item with an in-stock generic, and one controlled item.
- **Stock:** put it behind a mock POS adapter (`get_stock`, `reserve`, `release`, `commit`, plus an `as_of` timestamp). Reserve at approval or payment start, not when an item is added to the cart.
- **Order states:** use the brief's §5.3 sequence (clarification loop, approval expiry, `verified handover`, `closed`) in place of the 7-state list in Week 2.
- **Tools:** add `submit_prescription`, `get_review_status` and `respond_to_clarification`. Approve, reject, second check and handover are staff-only. `initiate_payment` becomes a customer button in Modes 02/03 and is not model-callable.
- **Errors:** add the §5.6 codes, using SUBJECT_CONDITION naming and per-language messages. Rename `DELIVERY_OUT_OF_COVERAGE` to fit the pattern (e.g. `DELIVERY_ZONE_UNSUPPORTED`).
- **Modes:** Mode 03 (BYOK) is the primary AI path. Mode 02 is optional and rate-limited (to be reprioritised in section 1 once the backend exists).
- **Demo second beat:** the controlled item refuses pickup-point collection.

## 1. Implementation Priority

| Priority | Deliverable |
|---|---|
| P0 | Functional responsive pharmacy storefront (Mode 01) |
| P0 | Authoritative deterministic backend operations |
| P0 | Authenticated staff review (`/staff/review`) and transaction safeguards |
| P0 | Open Agentic Web conformance (including official browser-runtime peer capability) |
| P0 | Default Wikisha AI (Mode 02) with secured cloud availability fallback |
| P1 | BYOK (`AI settings`) and independent second peer-site demonstration |
| P1 | M-Pesa Daraja sandbox and Nairobi fulfilment workflow |
| P1 | External remote MCP connectivity and authorization (after core conformance) |
| P2 | Additional multimodal and Kiswahili/Sheng capabilities |

## 2. Key Execution Rules

1. **Conformance first:** Fork and adapt the upstream `cognizant-ai-labs/agentic-web` pizza example (`examples/marrow_point_pizza_agentified`) in Week 1 to validate the browser runtime, manifest, network JSON, and public deployment early. Conformance is the Stage 1 pass/fail gate.
2. **Focus engineering effort on the small backend:** The upstream example stores orders in page memory and disables its MCP facade on static hosting. Wikisha's real build is the durable backend for catalogue, stock, order state machine, `/staff/review`, Daraja sandbox callbacks, and protected endpoints.
3. **Keep Mode 02 bounded and resilient:** Rate-limit default AI and provide a secured cloud availability fallback so public visitors and judges have reliable access throughout judging without relying on a local development machine. Modes 01 and 03 must continue working if Mode 02 is down.
4. **Prove Mode 04 minimally first:** Build an independent peer agentic site calling Wikisha's published network plus read-only HTTP/MCP discovery. Treat full OAuth external write authorization as a stretch goal.
5. **Simplify low-risk surfaces:** Implement Nairobi fulfilment as a config rules table with flat zone fees, `Account` as a lightweight session, and `Support` as a structured form.
6. **Licensing and rules hygiene:** Preserve Apache-2.0 notices and `NOTICE` attributions on all adapted upstream code, and recheck the full official rules before final submission.

## 3. Deadlines (East Africa Time, UTC+3)

| Milestone | EAT | UTC |
|---|---|---|
| Target early submission | Fri 8 Jan 2027 | 8 Jan 2027 |
| Contingency buffer | Sat 9 – Sun 10 Jan 2027 | 9–10 Jan 2027 |
| Official submission cutoff | **Mon 11 Jan 2027, 19:00** | 11 Jan, 16:00 |
| Judging window | Mon 11 Jan, 21:00 – Tue 19 Jan, 04:00 | 11 Jan 18:00 – 19 Jan 01:00 |
| Expected winners announcement | Tue 19 Jan 2027, 19:00 | 19 Jan, 16:00 |

Keep `https://wikisha.kwaix.dev` and Mode 02 inference online through **Tue 19 Jan 2027, 04:00 EAT**. Confirm final Devpost status reads `Submitted` and save proof of submission.

## 4. Five-Week Build Schedule (Dec 6 to Jan 8)

### Week 1 (Dec 6–12): Conformance-First Vertical Slice
- [x] Clone and pin `cognizant-ai-labs/agentic-web` into `references/agentic-web`; record the commit SHA and check upstream CSP and Trusted Types requirements.
- [x] Run `examples/marrow_point_pizza_agentified` locally and confirm preliminary reference commands (`build_network.mjs --check`, `check_partner.mjs`).
- [x] Adapt the example into Wikisha as a client-side routed SPA storefront (preserving Apache-2.0 headers and `NOTICE`), using muted lavender/black styling (`#D2CEE8`, `#E6E3F2`, `#161616`, `#FFFFFF`, `#205440`) and original/licensed assets.
- [x] Load ~20 synthetic Nairobi pharmacy, OTC, personal care, supplement, refreshment, and agrovet items.
- [x] Pass the pinned upstream network-build and local partner-discovery checks.
- [ ] Deploy publicly to `https://wikisha.kwaix.dev` and rerun conformance checks against the public site.

### Week 2 (Dec 13–19): Authoritative Small Backend
- [ ] Stand up the backend API and datastore (candidate stack: Cloudflare Workers + D1 + Pages) for catalogue, pricing, and inventory.
- [ ] Implement the durable order state machine (`cart` -> `submitted` -> `review` -> `awaiting payment` -> `verified` -> `preparing` -> `ready/handover`).
- [ ] Build the authenticated `/staff/review` workspace as an isolated HTML page (no customer agent runtime mounted) to approve or reject regulated items server-side.
- [ ] Wire M-Pesa Daraja sandbox STK push plus callback/status verification with idempotency keys.

### Week 3 (Dec 20–26): Agent Tools, BYOK, Fulfilment, and Safeguards
- [ ] Connect Wikisha's 13 candidate tools (`search_catalogue`, `get_product_details`, `check_availability`, `search_services`, `manage_cart`, `get_fulfilment_options`, `request_professional_review`, `get_checkout_quote`, `confirm_order`, `initiate_payment`, `get_payment_status`, `get_order_status`, `request_support`) to the authoritative backend.
- [ ] Wire Mode 03 BYOK/BYOM in `AI settings` (client-side key isolation) and verify Mode 01 manual parity across all 12 pages.
- [ ] Implement config-driven Nairobi fulfilment rules (store collection, pickup points, flat-fee limited delivery zones, and `DELIVERY_OUT_OF_COVERAGE` structured error responses).
- [ ] Test grounding, prompt injection, unauthorized review bypass, altered client pricing, and unsupported delivery rejection.

### Week 4 (Dec 27–Jan 2): Mode 02 Hosting, Mode 04 Peer, and Benchmarks
- [ ] Run the 20 to 30 fixed synthetic scenarios (3 to 5 runs per config, pre-set pass thresholds) locally on Ollama (`granite-4.2-3b`, `granite4.2:3b-q6`, `gemma4:e2b-it-qat`), tuning in order: model -> quantization -> measured context -> near-0 temperature/structured output -> 1.5–2x loop & p95 timeout limits -> concurrency (checking `ollama ps` for GPU offload).
- [ ] Deploy public Mode 02 inference with rate limiting and a secured cloud fallback; re-run the same benchmark suite on the live Mode 02 host and cloud fallback to lock final limits, and verify Modes 01 and 03 stay unaffected if Mode 02 is offline.
- [ ] Deploy an independent peer agentic website calling Wikisha's published network plus read-only discovery over HTTP/MCP (full OAuth external writes as stretch).
- [ ] Publish verified `X of N` counts, config metadata, and concrete failure examples.

### Week 5 (Jan 3–8): Polish, Demo Video, and Submission
- [ ] Polish responsive desktop/mobile UI, verify accessibility contrast, and test from a clean browser with no personal API keys.
- [ ] Reduce visible interface copy by roughly 7–14% from the current baseline (about 70 down to 60–65). Tighten repetitive headings, explanations, and help text while preserving the visual richness, layout, and interaction controls. Keep necessary labels, validation, and transaction and review guidance.
- [ ] Confirm compliance with the full official rules ([local snapshot](../references/open-agentic-web-official-rules-2026-12-06.txt) and [live rules](https://cognizant-agenticweb.devpost.com/rules)) and verify all Apache-2.0 attributions.
- [ ] Record a public YouTube demo under 2 minutes (own voice narration, live browser execution, clear fictional/sandbox labels) and capture site screenshots.
- [ ] Update the existing Devpost draft (`https://devpost.com/software/bizarrebazaar` -> **Wikisha**), populate required fields, submit by **8 Jan 2027**, and verify `Submitted` status.
- [ ] Use **Jan 9–10** only as buffer to retest public links and Mode 02 uptime.

## 5. Local Start and Preliminary Conformance Commands

```bash
git clone https://github.com/cognizant-ai-labs/agentic-web.git references/agentic-web
node --version   # Reference build scripts require Node.js 22+
ollama list
git -C references/agentic-web rev-parse HEAD
```

Preliminary checks from the upstream repository (adapt paths to the pinned commit):

```bash
node skills/agentify-website/scripts/build_network.mjs \
  /path/to/site/network.hocon --manifest /path/to/site/agent-manifest.json
node skills/agentify-website/scripts/build_network.mjs \
  /path/to/site/network.hocon --manifest /path/to/site/agent-manifest.json --check
node skills/agentify-website/scripts/serve_site.mjs /path/to/site --host 127.0.0.1 --port 8083
node skills/agentify-website/scripts/check_partner.mjs --help
```

These reference scripts are preliminary checks and may not be identical to the forthcoming official competition validator. Run the official validator once released.

## 6. Minimum Test Matrix

| Test area | Pass condition |
|---|---|
| Mode 01 manual shopping | Browse, cart, and order supported items with zero AI calls |
| Grounded catalogue | Agent returns fixture-backed price and stock without fabrication |
| Cart and quote integrity | Server recalculates totals; tampered client prices rejected |
| Professional review (`/staff/review`) | Regulated items blocked until approved by authenticated staff; rejections enforced |
| Fulfilment validation | Valid Nairobi options return authoritative fees; unsupported locations return `DELIVERY_OUT_OF_COVERAGE` with alternatives |
| Daraja sandbox payment | Verified sandbox completion; duplicate, failed, and timeout outcomes handled with idempotency |
| Security and isolation | Prompt injection, unauthorized access, and BYOK/peer key leakage blocked |
| Mode 02 public uptime | Remote browser runs default AI without an API key; cloud fallback activates cleanly |
| Mode 03 and Mode 04 | Client-side BYOK runs inside Wikisha; peer site queries Wikisha's published network with consent |
| Model benchmarks | Recorded TTFT, tokens/s, latency, RAM/VRAM/CPU/GPU, and `X of N` scores for Granite vs. Gemma |

## 7. Competition Deliverables and Judging

Judging has two stages: Stage 1 is pass/fail Open Agentic Web conformance; Stage 2 scores four equally weighted criteria (also used in order for tie-breaking): technological implementation, design, potential impact, and quality of the idea.

### Submission Checklist

- [ ] Public website live at `https://wikisha.kwaix.dev` with conforming public `.json` network, browser `runtime`, interaction interface, optional LLM/key settings, and website/peer interaction.
- [ ] Official competition validator passed and evidence recorded.
- [ ] Free, unrestricted judging access maintained through 19 Jan 2027 (no personal API key required).
- [ ] Devpost draft updated to **Wikisha** with accurate description, real technology tags, and public repo link (`https://github.com/kwisdomk/wikisha`, Apache-2.0).
- [ ] Public YouTube video under 2 minutes showing live browser execution with own voice narration (no AI narration, copyrighted music, or unauthorized logos).
- [ ] Website screenshot(s) uploaded to the required Devpost field (`29986`) and public URL supplied in custom field (`29985`).
- [ ] Optional reusable tool/service URL (`29987`) and description (`29988`) if built and shared.
- [ ] If Otari is used, supply Otari account email and 1–2 sentences of feedback.
- [ ] Early submission confirmed with `Submitted` status and clean-browser link verification.

### Two-Minute Demo Storyboard

| Time | Segment |
|---|---|
| 0:00–0:15 | Everyday AI interoperability problem and Wikisha manual storefront (Mode 01). |
| 0:15–0:45 | Journey A: built-in Wikisha AI (Mode 02) and BYOK switch in `AI settings` (Mode 03) running grounded catalogue/cart tools. |
| 0:45–1:10 | Safeguards: regulated item held for `/staff/review`; unsupported address returns `DELIVERY_OUT_OF_COVERAGE` with store collection fallback. |
| 1:10–1:30 | M-Pesa Daraja sandbox verified payment and order handover tracking. |
| 1:30–1:50 | Journey B / Mode 04: independent peer site querying Wikisha's published network plus conformance proof. |
| 1:50–1:58 | Real `X of N` evaluation results, public URL/repo, and fictional-pharmacy disclaimer. |

## 8. Official Resources

- Challenge overview: https://cognizant-agenticweb.devpost.com/
- Rules: https://cognizant-agenticweb.devpost.com/rules
- Resources and FAQ: https://cognizant-agenticweb.devpost.com/resources
- Reference repository: https://github.com/cognizant-ai-labs/agentic-web
- MVP specification: https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md
- Quickstart: https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/quickstart.md
- Agentify Website skill: https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website
- Pizza reference example: https://github.com/cognizant-ai-labs/agentic-web/tree/main/examples/marrow_point_pizza_agentified
- Safaricom Daraja: https://developer.safaricom.co.ke/
- Model Context Protocol (MCP) specification: https://modelcontextprotocol.io/specification
- Ollama documentation: https://docs.ollama.com/
- OWASP Top 10 for LLM Applications: https://genai.owasp.org/llm-top-10/
- MDN Web Security: https://developer.mozilla.org/en-US/docs/Web/Security
- Mozilla Otari (optional): https://otari.ai/
- NANDA Index (optional): https://nandaindex.org/
