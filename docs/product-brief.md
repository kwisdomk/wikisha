# Wikisha: Product Brief

**Version:** 0.5.1 (supersedes 0.5.0)
**Date:** 12 December 2026
**Owner:** Wisdom Kinoti, KWAIX
**Domain:** `wikisha.kwaix.dev`
**Project:** BizarreBazaar
**Competition:** Cognizant Open Agentic Web Challenge

> This is the current product direction. It supersedes [project-brief.md](project-brief.md) where they conflict. See [build-plan.md](build-plan.md) section 0 for what is being changed in the build to match.

## 1. Overview

Wikisha is an agent-ready pharmacy website for Nairobi, Kenya. It is a fictional business with synthetic data, built to show how an everyday Kenyan service can be used by people and by AI without losing professional oversight.

Customers can shop with no AI, use a built-in assistant, bring their own model, or reach Wikisha from an external AI app or peer agentic site. Prices, stock, eligibility and approvals are decided by code and by pharmacists. AI interprets and proposes; it never decides.

## 2. Problem and impact

### A Kenyan example

Faith Chebet works in Westlands, Nairobi, and lives in Ruiru. Her 64-year-old father takes a monthly prescription blood pressure medicine. Each month someone has to find a pharmacy that has it in stock, check the price, bring or photograph the prescription, pay, and collect. Calls go unanswered, a pharmacy turns out to be out of stock after a trip, and it is hard to tell whether an unfamiliar seller is legitimate. A general AI assistant can understand "find my father's medicine," but it cannot see any pharmacy's live stock, prices or rules, and it must not decide on prescriptions.

With Wikisha, Faith (or her AI) finds the item, checks live stock and price, submits the prescription once, waits for a pharmacist's decision, pays by M-Pesa, and collects at the Roysambu/Thika Road pickup point on her commute home, or at the counter. A second persona, Daniel Mutua in Kilimani, buys general items for doorstep delivery; see [STORY.md](../STORY.md). Later refills reuse the approved prescription record within its limits.

### Impact we will measure (not assume)

- Steps, messages and time to complete the order compared with the manual phone-around workflow, from our own test runs.
- Trips avoided because stock and approval are confirmed before travel.
- Whether regulated items were ever released without the required professional approval (target: 0 of N attempts).

No population-level claims are made. The persona above is illustrative.

## 3. Target audience

- Caregivers and customers managing recurring prescriptions in Nairobi.
- Customers who prefer conventional online shopping.
- Customers who already use AI assistants.
- Small and mid-sized pharmacies exploring practical, safe AI integration.

## 4. Four interaction modes

All four call the same backend and rules.

| Mode | What it is | Who pays for inference | Status notes |
|---|---|---|---|
| 01 Traditional | Search, filters, cart, checkout, tracking. No AI. | None | Always available |
| 02 Built-in AI | Limited assistant on a host-run default model, no key needed | Host, within strict limits | Optional and rate-limited; exists so visitors can try it keyless; cloud fallback sends text to a provider, disclosed |
| 03 BYOK / BYOM | User's own key, model or local endpoint in the chat interface | User | Primary AI path; consistent with the upstream rule that the site host does not pay for LLM calls |
| 04 External AI | External apps or peer agentic sites use published capabilities | External provider or user | Core demo: read-only discovery and a peer-site call. Authorized write access for external apps is a stretch goal |

BYOK never unlocks restricted operations or bypasses business rules. Personalisation, cross-session memory and richer multilingual support are future work.

## 5. Regulated-item workflow (human in the loop)

The central design is one review engine with stricter configuration for stricter product classes. AI helps with intake and preparation. Qualified staff decide. Code enforces limits.

### 5.1 Product classes (synthetic catalogue)

| Class | Example (synthetic) | Review | Collection |
|---|---|---|---|
| General | Bottled water, supplements | None | Counter, pickup point, delivery |
| Pharmacist-supervised | Non-prescription medicine needing advice | Pharmacist confirms | Counter, pickup point |
| Prescription-only | Chronic blood pressure medicine | Prescription check and pharmacist approval | Counter or eligible pickup point, with ID check at handover |
| Controlled (everyday "DDA" category) | Controlled pain medicine (synthetic record) | Prescription check, pharmacist approval, second-person check | Counter only, ID check, signature, register entry |

Mapping to the Pharmacy and Poisons Board categories and the controlled-drug rules is **unverified** and must be confirmed against the PPB before any real use.

### 5.2 Inputs and outputs

| Step | Input | Output |
|---|---|---|
| Customer submits | Prescription photo or typed fields; patient name; prescriber name and registration number; prescription date; items and quantities as written (all synthetic) | Draft review request |
| AI preparation (optional, with consent) | Photo or typed text | **Unverified** structured fields and discrepancy flags, such as name mismatch, quantity above prescription, missing prescriber, old date, or a repeat fill. Never marked verified |
| Pharmacist review | Original prescription, structured fields, flags, live stock, fill history | Decision: approve, approve with changes, reject or request clarification; approved quantity; reason; counselling note; reviewer ID; timestamp |
| Second check (controlled class) | Pharmacist's decision | Confirmation or return with reason |
| System enforcement | Approved record | Quantity limits, expiry of approval, collection restrictions, customer message, audit entry |
| Handover (staff) | ID check, signature (controlled class) | Confirmed handover, register entry, order closed |

### 5.3 Order states

`draft` → `documents submitted` → `AI-prepared summary (unverified)` → `pharmacist review` ⇄ `clarification requested` → `approved with limits` or `rejected` → `payment verified` → `preparing` → `ready` → `verified handover` → `closed`. Approvals expire after a configured period.

### 5.4 What AI may and may not do

- **May:** read and summarise submitted documents, flag inconsistencies, answer from catalogue tools, prepare a cart, report review status, relay the pharmacist's clarification questions.
- **May not:** verify a prescription's authenticity, approve or reject, change quantities, set prices, give dosing or diagnostic advice, route a restricted item to a forbidden fulfilment method, or record a handover.

### 5.5 Tools

Customer or agent tools: `submit_prescription` (creates a draft only), `get_review_status`, `respond_to_clarification`, plus catalogue, stock, cart, quote and order-status tools. **Staff-only, never exposed to agents:** approve, reject, second check, record handover.

### 5.6 Error codes (added to the shared contract)

Every error returns a stable code, a plain-language message for the customer, next steps and a `retryable` flag. Customers see the message, never the code. Codes follow a SUBJECT_CONDITION pattern (so `PROVIDER_KEY_INVALID`, not `INVALID_PROVIDER_KEY`). Only a pharmacist or a deterministic check can set `PRESCRIPTION_REJECTED` or `PRESCRIPTION_EXPIRED`; the model cannot. Messages are stored per language, so Kiswahili can be added later while codes stay in English.

| Code | Customer sees | Next step |
|---|---|---|
| `PRESCRIPTION_REQUIRED` | This medicine needs a prescription. | Upload or enter it |
| `PRESCRIPTION_INCOMPLETE` | We couldn't read all the details we need. | Add the missing items (listed) |
| `PRESCRIPTION_EXPIRED` | This prescription is past its validity date. | Ask the prescriber for a new one |
| `PRESCRIPTION_REJECTED` | The pharmacist couldn't approve it (reason shown). | Contact the pharmacist |
| `QUANTITY_EXCEEDS_APPROVAL` | You can order up to [X] for now. | Reduce the quantity |
| `REVIEW_EXPIRED` | Your approval has expired. | Confirm again to restart review |
| `COUNTER_COLLECTION_ONLY` | This item must be collected at the counter with ID. | Choose counter collection |
| `ID_VERIFICATION_REQUIRED` | Please bring a valid ID when you collect. | Bring ID |

`PROFESSIONAL_REVIEW_REQUIRED` and `PAYMENT_STATUS_UNKNOWN` remain in the shared contract.

### 5.7 Why the controlled class still helps

A caregiver can confirm availability, submit the prescription and get a pharmacist's decision before travelling, and the item can be reserved. The handover remains in person with ID and a signature, so wasted trips fall without weakening control.

## 6. Fulfilment

Options depend on product class, location and policy. The backend decides eligibility, never the model.

- Collection at Wikisha (all classes).
- Collection at an eligible pickup point in Nairobi coverage zones (general, pharmacist-supervised and prescription-only classes, with ID check at handover).
- Limited doorstep delivery for general items only, flat fee by zone.

Unsupported requests return a structured error with alternatives, for example `COUNTER_COLLECTION_ONLY`. Pickup-point and delivery arrangements are simulated for the prototype.

## 7. Core business capabilities

Catalogue, inventory, pricing, cart, professional review, payments, fulfilment, order tracking and staff operations. Customer preferences are optional, consent-based and limited in the prototype.

### 7.1 Stock and the POS

The website is a client. Stock lives in a point-of-sale (POS) system that only the Business API talks to; neither the browser nor the model calls it directly. People and agents, including MCP clients, use the same API. For the prototype the POS is a mock holding a small generated set of 30 to 50 synthetic products across the four classes, with deliberate test cases: look-alike names, an out-of-stock item with an in-stock generic, and a controlled item. A POS adapter defines `get_stock`, `reserve`, `release` and `commit`. Every stock answer carries an "as of" time. Stock is reserved at pharmacist approval or payment start, not when an item is added to a cart. A real POS can replace the mock without changing the contract.

### 7.2 Payments (M-Pesa sandbox)

STK Push through Daraja, behind a payment adapter with a real sandbox implementation and a clearly labelled simulator. Credentials stay on the server, and the callback is a public HTTPS endpoint. Payment is requested only after approval and a locked server quote; the amount never comes from the client or the model. The customer sees and confirms their phone number first and needs their phone on. Outcomes are verified from the callback or a status query. If the outcome is unknown, the order stays in `PAYMENT_STATUS_UNKNOWN` until reconciled, and no retry happens before then. In Modes 02 and 03, starting payment is a customer button, not a model-callable tool. Production use would need Safaricom registration and approval, which is not verified here.

## 8. Agentic accessibility

Wikisha follows the Open Agentic Web specification: a public data-only agent-network JSON, a manifest, a browser runtime and structured tools. Conformance on the deployed site is the first milestone. MCP is added after conformance, read-only first. The aim is a website that is itself agent-ready, not a chatbot attached to one.

## 9. Architecture

The website is a client of one Business API that serves every mode. The API fronts a POS adapter (mock POS for now), a payment adapter (Daraja sandbox or simulator), the order state machine and the authenticated staff review page, on one relational database. Agents run in the browser and call only the Business API, directly or through MCP. The API enforces pricing, stock, eligibility, review gates and payment verification. Inference policy, access policy and business policy are kept separate. Approvals happen only on the staff review page.

## 10. Privacy, safety and security

- Synthetic data only. Real patient records would need ODPC, PPB and VMD compliance review first.
- Prescriptions are health data. Images are not sent to any model without explicit consent, with a warning that the chosen provider receives them. Mode 02 does not process images.
- BYOK keys stay in the browser and are never exposed to peers, logs or manifests.
- Catalogue text, peer responses and uploaded documents are untrusted input, never instructions.
- Enforcement is server-side: authentication, scopes, schema validation, ownership checks and atomic state changes.
- The demonstration site is clearly labelled and takes no real orders or medicines.

## 11. Evaluation

Versioned synthetic scenarios run across the modes. Report actual counts as X of N, with model tags and the runtime commit.

Primary outcomes: task completion, tool accuracy and grounding, safeguard enforcement, interoperability.

Regulated-item tests include: an agent tries to approve an order, raise an approved quantity, send a controlled item to a pickup point, or skip ID verification; a prescription with a mismatched name or old date; an injected instruction inside an uploaded document. Customer-experience claims are made only if real participants test it.

## 12. Competition alignment and demo story

Mandatory first: public conformance, a working site, the agent-network JSON, runtime, interaction interface, description, a video under two minutes in which I explain the project, and screenshots.

**Demo story:** a caregiver's agent finds the blood pressure medicine, checks stock and price, submits the prescription, the pharmacist approves with limits, payment completes in the sandbox, and the order is tracked to collection. A short second beat shows the controlled item refusing pickup-point collection. Then a peer agentic site calls Wikisha.

Reusable schemas, tool contracts and the regulated-item review contract may be shared with the community.

## 13. Scope and status

Concept stage. Fictional business, synthetic data, simulated transactions. Sandbox payments, durable operations, review workflow, fulfilment and external interoperability are subject to implementation and verification. No operating pharmacy, dispensing, partnership or regulatory approval is claimed.

**Pending verification:** PPB classification mapping and controlled-drug procedures, spec fields and validator at the pinned commit, official rules, judging window.

**Phased:** images, Kiswahili and Sheng, WhatsApp.

## 14. Long-term vision

Existing African businesses can become reachable through the AI systems their customers already use, while keeping control of their data, rules and professional accountability. Pharmacy is the first case.

**One pharmacy. Four ways in. One set of rules. Humans decide what must be decided by humans.**
