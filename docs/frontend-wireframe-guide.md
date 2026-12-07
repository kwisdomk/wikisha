# Wikisha — Frontend Wireframe & Stitch Guide

**Updated:** 2026-12-06 | **Status:** Visual wireframe kit complete (`3rdfullfrontend.zip` — 11 screens reviewed)  
**Scope rule:** Google Stitch is used strictly for **visual layouts and design tokens**. All interactivity, copy/regulatory compliance, asset hygiene, and Open Agentic Web runtime wiring are revised during frontend implementation against [project-brief.md](project-brief.md) and [architecture-blueprint.md](architecture-blueprint.md).

---

## 1. Screen Inventory (12-Page Baseline + Overlays)

| Page / Overlay | Priority | Current Stitch Status | Notes |
|---|---|---|---|
| **Home** + Global Header/Footer | P0 | Complete (`wikisha_homepage`) | Includes live category/search filters, Cart Drawer, and inline Ask AI panel |
| **Shop / Catalogue** | P0 | Covered by `wikisha_homepage` | Add dedicated left filter sidebar (Category, OTC/Regulated, In-Stock) during build |
| **Product Details** | P0 | Complete (`wikisha_product_detail_rx`) | Clean 2-col layout + dosage/withdrawal table |
| **Services** | P0 | Complete (`wikisha_pharmacy_vet_services`) | Clean 2-col services list + appointment booking form |
| **Cart (Slide-over Drawer)** | P0 | Complete (`wikisha_homepage`) | Fix CTA link to point to `/checkout` instead of `FrontendConfigs.html` |
| **Checkout** | P0 | Complete (`wikisha_checkout_m_pesa`) | Add Pickup Points, inline structured error state, and Regulated Review notice during build |
| **Orders** | P0 | Complete (`wikisha_orders_tracking`) | Add 5-step lifecycle stepper (`Submitted → Review → Payment → Preparing → Handover`) during build |
| **AI Settings (4 Interaction Modes)** | P0 | Complete (`wikisha_ai_settings_4_interaction_modes`) | Modes 01–03 on Wikisha + Mode 04 (Peer Web + Remote MCP) + boundary table |
| **Staff Review (`/staff/review`)** | P0 | Complete (`wikisha_staff_review_queue`) | 60/40 split: Human (PPB) & Vet (VMD) filterable queue + review decision panel |
| **External AI Authorization (`/authorize`)** | P1 | Complete (`wikisha_external_ai_authorization`) | Centered 480px Mode 04 consent card + governance callout |
| **About & Support** | P1 | Complete (`wikisha_about_support`) | Fictional prototype notice, Nairobi coverage, FAQ accordion, and human escalation form |
| **Account** | P1 | Covered by Orders + Profile pattern | Assemble from existing card/form primitives during build |
| **Mobile (390px) — Home + AI Bottom Sheet** | P1 | Complete (`wikisha_mobile_home`, `wikisha_mobile_checkout_ai_sheet`) | Mobile header, category chips, and 65%-height AI bottom sheet with Verified Tool Actions |

---

## 2. Visual System Reference (Palette Decision On Hold)

All current Stitch wireframes use the **Deep Green & Sage** baseline (`wikisha_design_system.md`), while **Muted Lavender & Black** (`#D2CEE8`, `#E6E3F2`, `#161616`, `#FFFFFF`, `#205440`) remains open for final selection.

- **Implementation strategy:** Build with **semantic CSS variables / Tailwind tokens** (`--color-primary`, `--color-accent`, `--color-surface`, `--color-canvas`, `--color-ink`, `--color-border`) so switching or A/B-testing palettes later is a single token file change without touching component markup.
- **Current Wireframe Palette (Deep Green & Sage):** Primary `#124C3D`, Primary Hover `#00382B`, Accent `#729B89`, Canvas `#FFFFFF`, Surface `#F2F5F3`, Ink `#192321`, Muted Ink `#56615E`, Border Subtle `#DCE5DF`, Border Strong `#BEC9C5`, Available `#175040` / `#E8F3EF`, Restricted/Review `#6B3831` / `#FFEDEA`.
- **Elevation & Shapes:** Flat tonal surfaces with crisp `1px` borders. No drop shadows, no gradients, no `backdrop-blur`, no floating chat bubbles. Restrained radii (`4px` badges, `6px` buttons/inputs, `8px` cards).
- **Typography (Production CSS Stack):**
  - **UI Sans:** `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", "Instrument Sans", sans-serif`  
    *(Uses native SF Pro legally on Apple devices without self-hosting proprietary Apple font binaries, falling back cleanly to open-licensed Inter / Instrument Sans on Linux, Windows, and Android.)*
  - **Monospace (`tabular-nums`):** `"Red Hat Mono", ui-monospace, monospace` for KES prices, SKUs, order IDs, and handover codes.
- **Icons:** Lucide icons.

---

## 3. Copy-Paste Prompts for Remaining Stitch Screens

Paste these **one screen at a time** into the same Google Stitch project so they inherit your Deep Green design system and header/footer shell.

### Screen A — AI Settings (4 Interaction Modes)
*(Replaces `wikisha_frontend_configs_backend`)*

> Create the **AI Settings** page matching the Wikisha design system, header, and footer shell. Flat tonal surfaces, crisp 1px `#DCE5DF` borders, no drop shadows or gradients.
> **Page header:** Title "Interaction Modes & AI Settings". Subtitle: *"One business. Four interaction modes. One source of truth. The customer chooses how to interact. The AI interprets and plans. Wikisha validates and executes. Qualified professionals decide where required."*
> **Section 1 — On Wikisha (Modes 01–03):** 3 clean selectable cards stacked or in a 3-column row:
> - **01. Traditional Shopping** — Badge: `Inference: Nobody · On Wikisha`. Copy: "Conventional browsing, search, cart, checkout, and order tracking with zero AI involvement."
> - **02. Wikisha AI** *(Active state with 2px `#124C3D` border and `Active` badge)* — Badge: `Inference: Wikisha · On Wikisha`. Copy: "Limited built-in AI running in the browser runtime via Wikisha's company-managed model. No API key required."
> - **03. Personal AI (BYOK / BYOM)** — Badge: `Inference: Customer · On Wikisha`. Copy: "Connect your preferred compatible model and provider inside Wikisha's browser runtime." Include an inline configuration panel: `Provider` dropdown, `Model` text input, `API Key` password field, "Test Connection" button, and a calm privacy note: *"Credentials stay in your browser and are never stored on Wikisha servers."*
> **Section 2 — External Environment (Mode 04):** Full-width white card titled **04. External AI** with badge `Inference: External / Customer · External Environment`. Split into two bordered sub-panels side by side:
> - **Peer Agentic Websites:** "Execute Wikisha's published agent network in the caller's browser." Show a copyable manifest URL (`https://wikisha.kwaix.dev/...`) and badge `Public Discovery Enabled`.
> - **Standalone AI Applications (Remote MCP):** "Invoke Wikisha's exposed capabilities through supported integrations such as remote MCP." Show a copyable MCP endpoint URL and a compact table of **Authorized External Connections** (1 example client `Personal Assistant MCP`, scopes `Catalogue, Cart Quote`, and a `Revoke` button).
> **Section 3 — Interaction Boundaries Reference:** Clean 3-column table (`Mode`, `Who manages inference?`, `Where interaction occurs`) summarizing Traditional, Wikisha AI, Personal AI, and External AI.

---

### Screen B — Staff Review Queue (`/staff/review`)

> Create a minimal internal **Staff Review** workspace (`/staff/review`) matching the Wikisha design system (`#124C3D` Deep Green, `#F2F5F3` off-white surface, `#FFFFFF` canvas, 1px `#DCE5DF` borders, monospace IDs and KES totals).
> **Top Bar:** Wikisha mark + `Staff Review Workspace` badge on left; authenticated staff pill `Dr. A. Mwangi · Pharmacist (Simulated)` and "Sign Out" link on right.
> **Summary Strip (3 compact cards):** `Pending Review (3)` (highlighted in `#FFEDEA` / `#6B3831`), `Approved Today (12)` (`#E8F3EF` / `#175040`), `Rejected (1)` (neutral).
> **Main Two-Column Split (60% / 40%):**
> - **Left — Pending Regulated Orders Table:** Filter pills (`All Pending`, `Human Regulated`, `Veterinary Regulated`). Clean rows with columns: `Order ID` (`ORD-2026-4115`), `Customer`, `Regulated Item & Classification` (`Regulated · Human (PPB)` or `Regulated · Vet (VMD)`), `Fulfilment` (`Store Collection` / `Pickup Point`), `Submitted`, and `Inspect` button. Highlight row 1 as selected.
> - **Right — Selected Order Review Panel:** Shows Order ID, customer contact, regulated item details, customer review note, fulfilment method check (`In-person handover required`), a required **"Professional Review Decision Note"** textarea, and two full-width action buttons: primary Deep Green **"Approve for Payment & Fulfilment"** and outlined `#6B3831` **"Reject Order"**.

---

### Screen C — External AI Authorization (`/authorize`)

> Create a clean, high-trust **External AI Authorization** consent page (`/authorize`) matching the Wikisha design system. Centered single card (`max-width 480px`) on `#F2F5F3` off-white background with crisp `1px` `#DCE5DF` border.
> **Card Header:** Wikisha logo mark, lock icon, title "Authorize External AI Access", subtitle "An external AI client is requesting permission to interact with your Wikisha account."
> **Requesting Client Box (`#F2F5F3` inset):** Client name `Personal AI Client (Remote MCP)`, badge `Mode 04 · External AI`, signed-in customer `customer@example.com`.
> **Requested Permissions List (with check/shield icons):**
> - Read catalogue, stock availability, and Nairobi fulfilment eligibility
> - Manage cart and request authoritative KES quotations
> - Submit orders for payment and handover *(Requires explicit customer confirmation)*
> **Governance Notice Box (`#FFEDEA` / `#6B3831` subtle border):** *"Wikisha validates every action server-side. Regulated medicines still require qualified professional review before handover."*
> **Action Row:** Primary Deep Green button **"Authorize Connection"** and secondary outlined button **"Deny"**. Small footer note: "You can revoke external access anytime in AI Settings."

---

### Screen D — About & Support (Combined Reference Page)

> Create an **About & Support** page matching the Wikisha design system, header, and footer shell.
> **Page Header:** Title "About Wikisha & Customer Support", subtitle "Fictional Nairobi pharmacy & agrovet prototype demonstrating open, governed human-and-AI commerce."
> **Top 2-Column Section (About & Nairobi Coverage):**
> - **Left Card (Business Identity & Prototype Notice):** Explains Wikisha is a fictional Nairobi prototype built with synthetic product data, simulated professional review, and M-Pesa Daraja sandbox payments; does not sell real medicines or replace licensed healthcare professionals.
> - **Right Card (Nairobi Service Area & Fulfilment):** Lists operating hours (EAT), main Nairobi collection point, supported pickup zones, and limited doorstep delivery rules (unsupported areas return a clear validation error).
> **Bottom 2-Column Section (Support & Professional Escalation):**
> - **Left — Common Questions Accordion (4 items):** "How do regulated items get approved?", "Do I need AI or an API key to shop?", "Which Nairobi areas support doorstep delivery?", "How does M-Pesa sandbox payment work?"
> - **Right — Escalate to a Human / Support Form:** Simple form (`Topic` dropdown: Order Issue / Fulfilment / Pharmacist or Vet Enquiry, `Order ID (Optional)`, `Message` textarea, Deep Green button **"Send Support Request"**).

---

### Screen E — Mobile (390px) Pass *(Optional)*

> Create two **390px mobile** layouts matching the Wikisha design system:
> 1. **Mobile Home:** Slim prototype strip, compact header (Wikisha mark, search toggle, `Ask AI` icon button, Cart badge, menu icon), full-width search bar, horizontal scrollable 5-category pills, and single-column product cards with regulatory badges and `KES` prices.
> 2. **Mobile Checkout with Open AI Bottom Sheet:** Checkout summary dimmed behind a crisp white **bottom sheet (65% height)** with drag handle, header `Mode 02 · Wikisha AI (Local)` and settings link, 1 user query, 1 structured product card with `+ Add`, a collapsed `"Verified Tool Actions (2)"` row, and bottom text input.

---

## 4. Revision Checklist for the Frontend Build Stage

Do **not** spend extra Stitch prompts fixing these—apply them cleanly once frontend implementation starts:

### Architecture & Wiring
- [ ] **Discard `POST /ai/assist`:** Modes 02 & 03 run through the **Open Agentic Web browser runtime** (`cognizant-ai-labs/agentic-web`) calling registered site actions against Wikisha's authoritative Business API. Keep BYOK keys client-side only.
- [ ] **Global collapsible AI Drawer:** Make the Ask AI panel accessible from the header on *every* page (not just Home), displaying active mode (`02 Wikisha AI` / `03 Personal AI`) and a collapsible **Verified Tool Actions** trace.
- [ ] **Fix Cart Drawer CTA:** Point checkout button to `/checkout` (currently links to `FrontendConfigs.html` with label *"Proceed via Backend API"*).
- [ ] **Replace relative `.html` links** with real app routes (`/`, `/shop`, `/products/:id`, `/services`, `/cart`, `/checkout`, `/orders`, `/account`, `/ai-settings`, `/about`, `/support`, `/authorize`, `/staff/review`).

### Missing UI States to Add in Code
- [ ] **Checkout fulfilment cards:** Replace the simple dropdown with all 3 explicit fulfilment options (**Store Collection**, **Pickup Point**, **Limited Doorstep Delivery**).
- [ ] **Checkout validation error state:** Render server-returned structured errors (e.g., `DELIVERY_OUT_OF_COVERAGE`, regulated handover restriction) with suggested alternatives.
- [ ] **Checkout regulated-item banner:** Flag regulated items requiring `/staff/review` before payment/handover.
- [ ] **Orders 5-step stepper:** Add visual lifecycle progress (`Submitted → Review → Payment → Preparing → Handover`) and handover code display.
- [ ] **Home 4-mode strip:** Add *"One business. Four interaction modes. One source of truth."* summary strip linking to `/ai-settings`.
- [ ] **P0 Rx flow scope:** Use structured text/reference notes for regulated review in P0; keep file/image upload phased (`REQ-017`, P1).

### Copy, Regulatory & Asset Hygiene
- [ ] **Remove real-licence & nationwide claims (`REQ-009`, `REQ-014`):** Replace *"Licensed Kenyan Pharmacy"* and *"across Kenya"* with fictional prototype wording and *"Nairobi and supported environs"*.
- [ ] **Remove clinical AI claims:** Replace *"help verify dosages"* in hero copy with *"help discover products, check availability, and prepare your order"*.
- [ ] **Fix regulatory tags:** Use **PPB** (human medicines) and **VMD** (veterinary medicines), and include at least one **Regulated Human Medicine (`Pharmacist Review Required`)** item on Home/Shop.
- [ ] **Fix contact domain:** Replace `care@wikisha.co.ke` with clearly fictional prototype contact under `wikisha.kwaix.dev`.
- [ ] **Replace Stitch images:** Swap out temporary `lh3.googleusercontent.com/aida/...` URLs and the ~1 MB inline base64 PNGs with lightweight local/appropriately licensed assets.
- [ ] **Git hygiene:** Do not commit raw Stitch `.zip` exports (`frontend1stitch_*.zip`, `2ndfrontend.zip`) into repository history; move or remove them before committing.
