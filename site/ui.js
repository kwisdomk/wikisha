// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.
//
// Decoupled Wikisha SPA visual layer.
// Talks exclusively to App.page (site/app.js) so layouts and visual tokens can
// be redesigned freely without touching Open Agentic Web tools or tests.

import { App } from "./app.js";
import { catalogueRequest } from "./catalogue-client.js";
import { readOrders, submitCheckout } from "./checkout-client.js";
import { useCatalogueApi } from "./catalogue-mode.js";
import { STORE_INFO, CATEGORIES, FULFILMENT_CONFIG } from "./data/catalog.js";
import { PRODUCT_IMAGES } from "./data/product-images.js";

function formatKes(amount) {
  return `KES ${Number(amount || 0).toLocaleString("en-KE")}`;
}

// Pack tile: text stand-in for a pack image. Strength and pack size are shown large
// so look-alike variants (e.g. Losartan 50 vs 100) are never visually identical.
const STRENGTH_RE = /\d+(?:[.,/]\d+)*(?:\s*\/\s*\d+(?:\.\d+)?)?\s?(?:mg|mcg|g|ml|l|iu|%)\b/i;

function packTile(p, size) {
  const strength = (p.name.match(STRENGTH_RE) || [""])[0].replace(/\s+/g, " ");
  let shortName = p.name.replace(/\s*\([^)]*\)\s*$/, "");
  if (strength) shortName = shortName.replace(strength, "").replace(/\s{2,}/g, " ").trim();
  return el("div", { class: `pack-tile pack-${size}`, "aria-hidden": "true" }, [
    el("span", { class: "pack-name", text: shortName }),
    strength ? el("span", { class: "pack-strength", text: strength }) : null,
    p.packSize ? el("span", { class: "pack-size", text: p.packSize }) : null,
  ]);
}

function productMedia(p, size = "card") {
  const image = PRODUCT_IMAGES[p.id];
  if (!image) return packTile(p, size);
  const img = el("img", {
    class: `pack-img pack-${size}`,
    src: image.src,
    alt: image.alt || p.name,
    loading: "lazy",
    decoding: "async",
    width: size === "detail" ? 320 : 120,
    height: size === "detail" ? 320 : 120,
  });
  img.addEventListener("error", () => img.replaceWith(packTile(p, size)), { once: true });
  return img;
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

// Lightweight Trusted-Types-safe inline SVG stroke icons (no external CDN, no innerHTML)
const ICON_PATHS = {
  human_pharma: [
    "M10.5 20.5 19 12a4.95 4.95 0 1 0-7-7l-8.5 8.5a4.95 4.95 0 0 0 7 7Z",
    "m8.5 8.5 7 7",
  ],
  veterinary_agrovet: [
    "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z",
    "M9 12h6",
    "M12 9v6",
  ],
  personal_care: [
    "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z",
  ],
  supplements: [
    "M12 2v20",
    "M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  ],
  refreshments: [
    "M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z",
  ],
  sparkles: [
    "M12 3l1.6 4.8L18.4 9.4l-4.8 1.6L12 15.8l-1.6-4.8L5.6 9.4l4.8-1.6L12 3Z",
    "M5 17l.8 2.2L8 20l-2.2.8L5 23l-.8-2.2L2 20l2.2-.8L5 17Z",
  ],
};

function categoryIcon(key, size = 20) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.75");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ICON_PATHS[key] || ICON_PATHS.human_pharma) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

export class WikishaUI {
  constructor(store) {
    this.store = store;
    this.route = "/";
    this.filters = { query: "", category: "", regulatedOnly: false, inStockOnly: false };
    this.checkoutForm = {
      customerName: "",
      contactPhone: "",
      method: "store_collection",
      pickupPointId: FULFILMENT_CONFIG.pickupPoints[0].id,
      location: "",
      reviewNote: "",
    };
    this.checkoutFeedback = null;
    this.submittingCheckout = false;
    this.ordersState = useCatalogueApi ? "loading" : "ready";
    this.supportFeedback = null;
    this.cartOpen = false;
    this.aiOpen = false;
    this.catalogueRequest = 0;
    this.catalogueState = useCatalogueApi ? "loading" : "ready";
  }

  mount() {
    if (typeof document === "undefined" || !document.querySelector("#spa-view")) return;

    this.route = this._readRoute();
    this.store.subscribe(() => this.render());

    const menu = document.querySelector("#toggle-menu-btn");
    const closeMenu = () => menu?.setAttribute("aria-expanded", "false");
    menu?.addEventListener("click", () => {
      const expanded = menu.getAttribute("aria-expanded") === "true";
      menu.setAttribute("aria-expanded", String(!expanded));
    });
    const compactHeader = window.matchMedia("(max-width: 42rem)");
    compactHeader.addEventListener("change", closeMenu);

    window.addEventListener("popstate", () => {
      this.route = this._readRoute();
      closeMenu();
      this.refreshCatalogue();
    });

    document.addEventListener("click", (ev) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const link = ev.target.closest("a[data-route]");
      if (!link) return;
      ev.preventDefault();
      if (menu?.getAttribute("aria-expanded") === "true" && link.closest("#main-nav")) menu.focus();
      closeMenu();
      this.navigate(link.getAttribute("data-route"));
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (menu?.getAttribute("aria-expanded") === "true") {
          closeMenu();
          if (document.activeElement?.closest("#main-nav")) menu.focus();
        }
        if (this.cartOpen) this.toggleCart(false);
        if (this.aiOpen) this.toggleAiPanel(false);
      }
    });

    const headerSearch = document.querySelector("#header-search-form");
    const headerSearchInput = document.querySelector("#header-search-input");
    if (headerSearch && headerSearchInput) {
      headerSearch.addEventListener("submit", (e) => {
        e.preventDefault();
        this.filters.query = headerSearchInput.value.trim();
        this.navigate("/shop");
      });
    }

    const cartBtn = document.querySelector("#toggle-cart-btn");
    if (cartBtn) cartBtn.addEventListener("click", () => this.toggleCart());
    const closeCartBtn = document.querySelector("#close-cart-btn");
    if (closeCartBtn) closeCartBtn.addEventListener("click", () => this.toggleCart(false));
    const cartBackdrop = document.querySelector("#cart-backdrop");
    if (cartBackdrop) cartBackdrop.addEventListener("click", () => this.toggleCart(false));

    const aiBtn = document.querySelector("#toggle-ai-btn");
    if (aiBtn) aiBtn.addEventListener("click", () => this.toggleAiPanel());
    const closeAiBtn = document.querySelector("#close-ai-btn");
    if (closeAiBtn) closeAiBtn.addEventListener("click", () => this.toggleAiPanel(false));
    const aiBackdrop = document.querySelector("#ai-backdrop");
    if (aiBackdrop) aiBackdrop.addEventListener("click", () => this.toggleAiPanel(false));

    this.refreshCatalogue();
  }

  async refreshCatalogue() {
    if (!useCatalogueApi) {
      this.render();
      return;
    }
    const request = ++this.catalogueRequest;
    this.catalogueState = "loading";
    const showOrders = this.route === "/orders" || this.route === "/account";
    if (showOrders) this.ordersState = "loading";
    this.render();
    const [result, orders] = await Promise.all([
      catalogueRequest("snapshot"),
      showOrders ? readOrders() : null,
    ]);
    if (request !== this.catalogueRequest) return;
    const products = result.ok ? result.products : [];
    const changed = JSON.stringify(this.store.products) !== JSON.stringify(products);
    if (changed) {
      this.store.setProducts(products);
      this.store.cartVersion += 1;
    }
    this.catalogueState = result.ok ? "ready" : "error";
    if (orders) {
      this.ordersState = orders.ok ? "ready" : "error";
      this.store.orders = orders.ok ? orders.orders : [];
    }
    this.render();
  }

  _readRoute() {
    if (typeof window === "undefined") return "/";
    const { hash, pathname } = window.location;
    const route = hash.startsWith("#/") ? hash.slice(1) : pathname;
    const path = route.replace(/\/+$/, "") || "/";
    return path === "/index.html" ? "/" : path;
  }

  navigate(path) {
    this.route = path;
    this.cartOpen = false;
    if (typeof window !== "undefined") {
      try {
        window.history.pushState({}, "", path);
      } catch {
        window.location.hash = `#${path}`;
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    this.refreshCatalogue();
  }

  toggleCart(force) {
    this.cartOpen = typeof force === "boolean" ? force : !this.cartOpen;
    if (this.cartOpen) this.toggleAiPanel(false);
    this.renderCartDrawer();
  }

  toggleAiPanel(force) {
    this.aiOpen = typeof force === "boolean" ? force : !this.aiOpen;
    if (this.aiOpen) {
      this.cartOpen = false;
      this.renderCartDrawer();
    }
    const shell = document.querySelector("#assistant-shell");
    const backdrop = document.querySelector("#ai-backdrop");
    if (shell) shell.classList.toggle("is-open", this.aiOpen);
    if (backdrop) backdrop.classList.toggle("is-open", this.aiOpen);
    const btn = document.querySelector("#toggle-ai-btn");
    if (btn) btn.setAttribute("aria-expanded", String(this.aiOpen));
  }

  render() {
    if (typeof document === "undefined") return;
    this.renderHeaderState();
    this.renderCartDrawer();
    const mount = document.querySelector("#spa-view");
    if (!mount) return;
    mount.replaceChildren();

    const r = this.route;
    const usesCatalogue = ["/", "/shop", "/cart", "/checkout"].includes(r) || r.startsWith("/product/");
    if (usesCatalogue && this.catalogueState !== "ready") {
      const loading = this.catalogueState === "loading";
      mount.appendChild(el("section", { class: "card form-stack" }, [
        el("h1", { text: loading ? "Loading catalogue…" : "Catalogue unavailable" }),
        loading ? null : el("button", {
          class: "btn btn-outline",
          type: "button",
          text: "Try again",
          onClick: () => this.refreshCatalogue(),
        }),
      ]));
      return;
    }
    if (r === "/" || r === "") mount.appendChild(this.viewHome());
    else if (r === "/shop") mount.appendChild(this.viewShop());
    else if (r.startsWith("/product/")) mount.appendChild(this.viewProduct(r.slice("/product/".length)));
    else if (r === "/services") mount.appendChild(this.viewServices());
    else if (r === "/cart") mount.appendChild(this.viewCartPage());
    else if (r === "/checkout") mount.appendChild(this.viewCheckout());
    else if (r === "/orders") mount.appendChild(this.viewOrders());
    else if (r === "/account") mount.appendChild(this.viewAccount());
    else if (r === "/ai-settings") mount.appendChild(this.viewAiSettings());
    else if (r === "/about" || r === "/support") mount.appendChild(this.viewAboutSupport());
    else if (r === "/authorize") mount.appendChild(this.viewAuthorize());
    else mount.appendChild(this.viewHome());
  }

  renderHeaderState() {
    const cart = this.store.getCartState();
    const badge = document.querySelector("#cart-count");
    if (badge) badge.textContent = String(cart.itemCount);
    const headerInput = document.querySelector("#header-search-input");
    if (headerInput && document.activeElement !== headerInput) {
      headerInput.value = this.filters.query;
    }
    for (const link of document.querySelectorAll("nav a[data-route]")) {
      const target = link.getAttribute("data-route");
      const active = target === this.route || (target === "/shop" && this.route.startsWith("/product/"));
      link.classList.toggle("is-active", active);
    }
  }

  renderCartDrawer() {
    const drawer = document.querySelector("#cart-drawer");
    const backdrop = document.querySelector("#cart-backdrop");
    const body = document.querySelector("#cart-drawer-body");
    if (!drawer || !body) return;
    drawer.classList.toggle("is-open", this.cartOpen);
    if (backdrop) backdrop.classList.toggle("is-open", this.cartOpen);

    const cart = this.store.getCartState();
    body.replaceChildren();

    if (cart.items.length === 0) {
      body.appendChild(
        el("div", { class: "empty-state" }, [
          el("p", { class: "muted-sm", text: "Your shopping cart is empty." }),
          el("button", {
            class: "btn btn-primary",
            type: "button",
            text: "Browse Catalogue",
            onClick: () => this.navigate("/shop"),
          }),
        ])
      );
      return;
    }

    if (cart.requiresProfessionalReview) {
      body.appendChild(
        el("div", { class: "notice notice-review" }, [
          el("strong", { text: "Professional review gate: " }),
          "Regulated item(s) in cart require qualified staff review on /staff/review before payment and handover.",
        ])
      );
    }

    const list = el("ul", { class: "cart-list" });
    for (const line of cart.items) {
      list.appendChild(
        el("li", { class: "cart-line" }, [
          el("div", { class: "cart-line-main" }, [
            el("a", {
              href: `/product/${line.id}`,
              "data-route": `/product/${line.id}`,
              class: "cart-line-title",
              text: line.name,
            }),
            el("span", {
              class: "mono muted-xs",
              text: `${formatKes(line.unitPriceKes)} × ${line.quantity} = ${formatKes(line.lineTotalKes)}`,
            }),
            line.requiresReview ? el("span", { class: "badge badge-review", text: line.classificationLabel }) : null,
          ]),
          el("div", { class: "qty-controls" }, [
            el("button", {
              type: "button",
              class: "btn-icon",
              "aria-label": `Decrease ${line.name}`,
              text: "−",
              onClick: () => this.store.manageCart({ operation: "set", productId: line.id, quantity: line.quantity - 1 }),
            }),
            el("span", { class: "mono qty-num", text: String(line.quantity) }),
            el("button", {
              type: "button",
              class: "btn-icon",
              "aria-label": `Increase ${line.name}`,
              text: "+",
              onClick: () => this.store.manageCart({ operation: "add", productId: line.id, quantity: 1 }),
            }),
          ]),
        ])
      );
    }
    body.appendChild(list);

    body.appendChild(
      el("div", { class: "cart-summary" }, [
        el("div", { class: "summary-row" }, [
          el("span", { class: "muted-sm", text: "Authoritative Subtotal" }),
          el("strong", { class: "mono price-lg", text: formatKes(cart.subtotalKes) }),
        ]),
        el("p", { class: "muted-xs", text: "Nairobi fulfilment options and fees are calculated on Checkout." }),
        el("div", { class: "stack-sm" }, [
          el("button", {
            type: "button",
            class: "btn btn-primary btn-full",
            text: "Continue to Checkout →",
            onClick: () => this.navigate("/checkout"),
          }),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-full",
            text: "Clear Cart",
            onClick: () => this.store.manageCart({ operation: "clear" }),
          }),
        ]),
      ])
    );
  }

  _productCard(p) {
    return el("article", { class: "product-card" }, [
      el("a", {
        href: `/product/${p.id}`,
        "data-route": `/product/${p.id}`,
        class: `product-visual ${p.requiresReview ? "is-regulated" : ""}`,
        "aria-label": `View details for ${p.name}`,
      }, [
        el("div", { class: "visual-top" }, [
          el("span", {
            class: `badge ${p.requiresReview ? "badge-review" : "badge-ok"}`,
            text: p.requiresReview ? `${p.regulator} Review` : p.classificationLabel.split(" · ")[0],
          }),
          el("span", {
            class: `stock-dot ${p.inStock ? "in-stock" : "out-stock"}`,
            text: p.inStock ? `${p.stock} left` : "Out of stock",
          }),
        ]),
        el("div", { class: "visual-emblem" }, [productMedia(p, "card")]),
      ]),
      el("div", { class: "product-body" }, [
        el("div", { class: "mono muted-xs", text: `${p.sku} · ${p.packSize}` }),
        el("h3", { class: "product-title" }, [
          el("a", { href: `/product/${p.id}`, "data-route": `/product/${p.id}`, text: p.name }),
        ]),
        el("p", { class: "product-summary", text: p.summary }),
      ]),
      el("footer", { class: "product-foot" }, [
        el("span", { class: "price mono", text: formatKes(p.priceKes) }),
        el("button", {
          type: "button",
          class: "btn btn-primary btn-sm",
          disabled: !p.inStock,
          text: p.inStock ? "+ Add" : "Unavailable",
          onClick: () => {
            const res = this.store.manageCart({ operation: "add", productId: p.id, quantity: 1 });
            if (res.ok) this.toggleCart(true);
          },
        }),
      ]),
    ]);
  }

  viewHome() {
    const all = this.store.searchCatalogue().products;
    // Curate 8 balanced featured products across all 5 categories (including 1 PPB & 1 VMD)
    const featuredIds = [
      "hum-paracetamol-500",
      "hum-ors-sachets",
      "hum-bp-monitor",
      "hum-amoxicillin-500",
      "vet-poultry-multivit",
      "vet-albendazole-10",
      "pc-ceramide-lotion",
      "ref-highland-water-500",
    ];
    const featured = featuredIds.map((id) => all.find((p) => p.id === id)).filter(Boolean);

    return el("div", { class: "page-stack" }, [
      el("section", { class: "hero-band" }, [
        el("div", { class: "hero-primary" }, [
          el("span", { class: "eyebrow", text: "Nairobi & Supported Environs · Open Agentic Web Storefront" }),
          el("h1", { class: "hero-title", text: "Your everyday pharmacy, connected." }),
          el("p", {
            class: "hero-lead",
            text: "Shop human pharmaceuticals, agrovet supplies, personal care, and supplements manually—or collaborate with Wikisha's open agentic assistant backed by deterministic pricing, Nairobi fulfilment rules, and professional review.",
          }),
          el("div", { class: "hero-cta-row" }, [
            el("a", { href: "/shop", "data-route": "/shop", class: "btn btn-primary btn-lg", text: "Browse Catalogue" }),
            el("button", {
              type: "button",
              class: "btn btn-accent btn-lg",
              onClick: () => this.toggleAiPanel(true),
            }, [categoryIcon("sparkles", 16), "Open Ask AI Drawer"]),
          ]),
        ]),
        el("aside", { class: "hero-card" }, [
          el("div", { class: "hero-card-head" }, [
            el("span", { class: "badge badge-ok", text: "Moi Avenue Counter · Open Mon-Sat" }),
            el("span", { class: "mono muted-xs", text: "EAT (UTC+3)" }),
          ]),
          el("dl", { class: "compact-dl" }, [
            el("dt", { text: "Store Collection" }),
            el("dd", { text: "Moi Avenue, Nairobi CBD · KES 0" }),
            el("dt", { text: "Nairobi Pickup Desks" }),
            el("dd", { text: "CBD, Kilimani, Karen, Thika Rd · KES 150-200" }),
            el("dt", { text: "Limited Delivery" }),
            el("dd", { text: "Supported Nairobi zones (OTC only) · KES 250-450" }),
            el("dt", { text: "Regulated Gate" }),
            el("dd", { text: "PPB & VMD items require /staff/review approval" }),
          ]),
        ]),
      ]),

      el("section", { class: "mode-ribbon", "aria-label": "Four interaction modes" }, [
        this._modeTile("01", "Traditional Shopping", "Zero-AI storefront, cart & checkout", "/shop"),
        this._modeTile("02", "Wikisha AI", "Built-in assistant (Week 4 public host)", "/ai-settings"),
        this._modeTile("03", "Personal AI (BYOK)", "Client-side key in browser runtime", "/ai-settings"),
        this._modeTile("04", "External AI", "Open manifest & read-only peer bridge", "/ai-settings"),
      ]),

      el("section", { class: "section-block" }, [
        el("div", { class: "section-head" }, [
          el("div", {}, [
            el("h2", { text: "Shop by Department" }),
            el("p", { class: "muted-sm", text: "Select a category to filter the authoritative synthetic catalogue." }),
          ]),
          el("a", { href: "/shop", "data-route": "/shop", class: "text-link", text: `All ${all.length} products →` }),
        ]),
        el(
          "div",
          { class: "dept-rail" },
          CATEGORIES.map((c) => {
            const count = this.store.products.filter((p) => p.category === c.id).length;
            return el("button", {
              type: "button",
              class: "dept-tile",
              onClick: () => {
                this.filters.category = c.id;
                this.navigate("/shop");
              },
            }, [
              el("div", { class: "dept-icon-box" }, [categoryIcon(c.id, 18)]),
              el("strong", { text: c.shortLabel }),
              el("span", { class: "mono muted-xs", text: `${count} items` }),
            ]);
          })
        ),
      ]),

      el("section", { class: "section-block" }, [
        el("div", { class: "section-head" }, [
          el("div", {}, [
            el("h2", { text: "Featured Catalogue" }),
            el("p", { class: "muted-sm", text: "Balanced sample across OTC, PPB human regulated, VMD veterinary regulated, personal care, and hydration." }),
          ]),
          el("a", { href: "/shop", "data-route": "/shop", class: "text-link", text: "Explore full catalogue →" }),
        ]),
        el("div", { class: "product-grid" }, featured.map((p) => this._productCard(p))),
      ]),
    ]);
  }

  _modeTile(num, title, desc, route) {
    return el("a", { href: route, "data-route": route, class: "mode-tile" }, [
      el("span", { class: "mono mode-num", text: num }),
      el("div", { class: "mode-copy" }, [
        el("strong", { text: title }),
        el("span", { class: "muted-xs", text: desc }),
      ]),
    ]);
  }

  viewShop() {
    const res = this.store.searchCatalogue({
      query: this.filters.query,
      category: this.filters.category,
      classification: this.filters.regulatedOnly ? "regulated" : "",
      inStockOnly: this.filters.inStockOnly,
    });

    const searchInput = el("input", {
      type: "search",
      class: "input",
      id: "catalogue-filter",
      placeholder: "Filter by name, SKU, or category…",
      value: this.filters.query,
      onInput: (e) => {
        this.filters.query = e.target.value;
        const cursor = e.target.selectionStart;
        this.render();
        const nextSearch = document.querySelector("#catalogue-filter");
        nextSearch.focus();
        if (cursor !== null) nextSearch.setSelectionRange(cursor, cursor);
      },
    });

    return el("div", { class: "page-stack" }, [
      el("div", { class: "page-header-row" }, [
        el("div", {}, [
          el("h1", { text: "Catalogue" }),
          el("p", { class: "muted-sm", text: `Showing ${res.count} of ${this.store.products.length} synthetic Nairobi items · Authoritative KES prices` }),
        ]),
        this.filters.category || this.filters.query || this.filters.regulatedOnly || this.filters.inStockOnly
          ? el("button", {
              type: "button",
              class: "btn btn-outline btn-sm",
              text: "Clear all filters",
              onClick: () => {
                this.filters = { query: "", category: "", regulatedOnly: false, inStockOnly: false };
                this.render();
              },
            })
          : null,
      ]),
      el("div", { class: "shop-layout" }, [
        el("aside", { class: "card filter-sidebar" }, [
          el("h3", { text: "Refine Results" }),
          el("label", { class: "field-label" }, ["Keyword", searchInput]),
          el("div", { class: "filter-stack" }, [
            el("span", { class: "field-label", text: "Department" }),
            el("button", {
              type: "button",
              class: `filter-row-btn ${this.filters.category === "" ? "is-active" : ""}`,
              onClick: () => {
                this.filters.category = "";
                this.render();
              },
            }, [el("span", { text: "All Departments" }), el("span", { class: "mono muted-xs", text: String(this.store.products.length) })]),
            ...CATEGORIES.map((c) => {
              const count = this.store.products.filter((p) => p.category === c.id).length;
              return el("button", {
                type: "button",
                class: `filter-row-btn ${this.filters.category === c.id ? "is-active" : ""}`,
                onClick: () => {
                  this.filters.category = c.id;
                  this.render();
                },
              }, [el("span", { text: c.shortLabel }), el("span", { class: "mono muted-xs", text: String(count) })]);
            }),
          ]),
          el("hr"),
          el("label", { class: "check-row" }, [
            el("input", {
              type: "checkbox",
              checked: this.filters.regulatedOnly,
              onChange: (e) => {
                this.filters.regulatedOnly = e.target.checked;
                this.render();
              },
            }),
            "Regulated only (PPB / VMD)",
          ]),
          el("label", { class: "check-row" }, [
            el("input", {
              type: "checkbox",
              checked: this.filters.inStockOnly,
              onChange: (e) => {
                this.filters.inStockOnly = e.target.checked;
                this.render();
              },
            }),
            "In stock only",
          ]),
        ]),
        el(
          "div",
          { class: "product-grid" },
          res.products.length > 0
            ? res.products.map((p) => this._productCard(p))
            : [el("div", { class: "card empty-state", text: "No products match your active filters." })]
        ),
      ]),
    ]);
  }

  viewProduct(productId) {
    let id;
    try {
      id = decodeURIComponent(productId);
    } catch {
      id = "";
    }
    const res = this.store.getProductDetails(id);
    if (!res.ok) {
      return el("div", { class: "card empty-state" }, [
        el("h1", { text: "Product not found" }),
        el("p", { class: "muted-sm", text: res.reason }),
        el("a", { href: "/shop", "data-route": "/shop", class: "btn btn-primary", text: "Back to Catalogue" }),
      ]);
    }
    const p = res.product;
    return el("div", { class: "page-stack" }, [
      el("a", { href: "/shop", "data-route": "/shop", class: "text-link", text: "← Back to Catalogue" }),
      el("div", { class: "split-60-40" }, [
        el("div", { class: "card form-stack" }, [
          el("div", { class: "card-top" }, [
            el("span", { class: `badge ${p.requiresReview ? "badge-review" : "badge-ok"}`, text: p.classificationLabel }),
            el("span", { class: "mono muted-xs", text: `${p.sku} · ${p.packSize}` }),
          ]),
          el("div", { class: `detail-media ${p.requiresReview ? "is-regulated" : ""}` }, [productMedia(p, "detail")]),
          el("h1", { text: p.name }),
          el("p", { class: "lead", text: p.summary }),
          el("p", { class: "muted-sm", text: p.details }),
          el("hr"),
          el("dl", { class: "spec-list" }, [
            el("dt", { text: "Authoritative Price" }),
            el("dd", { class: "mono", text: formatKes(p.priceKes) }),
            el("dt", { text: "Live Stock Count" }),
            el("dd", { class: "mono", text: p.inStock ? `${p.stock} available` : "0 (Out of stock)" }),
            el("dt", { text: "Fulfilment & Handover" }),
            el("dd", { text: p.handoverNote }),
          ]),
        ]),
        el("aside", { class: "card sticky-panel form-stack" }, [
          el("div", { class: "summary-row" }, [
            el("span", { class: "muted-sm", text: "Unit Price" }),
            el("strong", { class: "mono price-lg", text: formatKes(p.priceKes) }),
          ]),
          p.requiresReview
            ? el("div", { class: "notice notice-review" }, [
                el("strong", { text: `${p.regulator} Regulated Item: ` }),
                `Requires ${p.reviewRole} approval on /staff/review prior to payment and in-person handover. Doorstep delivery disabled.`,
              ])
            : el("div", { class: "notice notice-ok", text: "Eligible for Store Collection, Nairobi Pickup Points, and supported Nairobi Doorstep Delivery." }),
          el("button", {
            type: "button",
            class: "btn btn-primary btn-full btn-lg",
            disabled: !p.inStock,
            text: p.inStock ? `Add to Cart — ${formatKes(p.priceKes)}` : "Currently Out of Stock",
            onClick: () => {
              const added = this.store.manageCart({ operation: "add", productId: p.id, quantity: 1 });
              if (added.ok) this.toggleCart(true);
            },
          }),
          el("button", {
            type: "button",
            class: "btn btn-outline btn-full",
            text: "Ask Wikisha AI about stock & fulfilment",
            onClick: () => this.toggleAiPanel(true),
          }),
        ]),
      ]),
    ]);
  }

  viewServices() {
    const services = this.store.searchServices().services;
    return el("div", { class: "page-stack" }, [
      el("div", {}, [
        el("h1", { text: "Pharmacy & Veterinary Services" }),
        el("p", { class: "muted-sm", text: "Defined counter services at Wikisha (Nairobi CBD prototype). AI discovers services; qualified staff deliver them." }),
      ]),
      el(
        "div",
        { class: "two-col" },
        services.map((s) =>
          el("article", { class: "card form-stack" }, [
            el("div", { class: "card-top" }, [
              el("span", { class: "badge badge-ok", text: s.department }),
              el("span", { class: "mono price", text: s.feeKes === 0 ? "Free" : formatKes(s.feeKes) }),
            ]),
            el("h2", { text: s.name }),
            el("p", { class: "muted-sm", text: s.summary }),
            el("dl", { class: "spec-list" }, [
              el("dt", { text: "Duration" }),
              el("dd", { text: `${s.durationMinutes} mins` }),
              el("dt", { text: "Hours" }),
              el("dd", { text: s.availability }),
            ]),
          ])
        )
      ),
    ]);
  }

  viewCartPage() {
    const cart = this.store.getCartState();
    return el("div", { class: "page-stack" }, [
      el("h1", { text: "Shopping Cart" }),
      cart.items.length === 0
        ? el("div", { class: "card empty-state" }, [
            el("p", { class: "muted-sm", text: "Your cart is empty." }),
            el("a", { href: "/shop", "data-route": "/shop", class: "btn btn-primary", text: "Browse Catalogue" }),
          ])
        : el("div", { class: "card form-stack" }, [
            ...cart.items.map((line) =>
              el("div", { class: "summary-row" }, [
                el("span", { text: `${line.name} × ${line.quantity}` }),
                el("strong", { class: "mono", text: formatKes(line.lineTotalKes) }),
              ])
            ),
            el("hr"),
            el("div", { class: "summary-row" }, [
              el("strong", { text: "Authoritative Subtotal" }),
              el("strong", { class: "mono price-lg", text: formatKes(cart.subtotalKes) }),
            ]),
            el("div", { class: "hero-cta-row" }, [
              el("a", { href: "/checkout", "data-route": "/checkout", class: "btn btn-primary", text: "Proceed to Checkout →" }),
              el("button", {
                type: "button",
                class: "btn btn-outline",
                text: "Clear Cart",
                onClick: () => this.store.manageCart({ operation: "clear" }),
              }),
            ]),
          ]),
    ]);
  }

  viewCheckout() {
    const cart = this.store.getCartState();
    const quote = cart.items.length > 0 ? this.store.getCheckoutQuote(this.checkoutForm) : null;

    return el("div", { class: "page-stack" }, [
      el("div", {}, [
        el("h1", { text: "Checkout & Nairobi Fulfilment" }),
        el("p", { class: "muted-sm", text: "All totals, coverage zones, and PPB/VMD review rules are validated deterministically." }),
      ]),
      cart.items.length === 0
        ? el("div", { class: "card empty-state" }, [
            el("p", { class: "muted-sm", text: "Add items to your cart before checking out." }),
            el("a", { href: "/shop", "data-route": "/shop", class: "btn btn-primary", text: "Go to Catalogue" }),
          ])
        : el("div", { class: "split-60-40" }, [
            el("form", {
              class: "card form-stack",
              onSubmit: async (e) => {
                e.preventDefault();
                if (this.submittingCheckout) return;
                this.submittingCheckout = true;
                this.render();
                const res = await submitCheckout(this.store, {
                  ...this.checkoutForm,
                  expectedVersion: cart.version,
                });
                this.submittingCheckout = false;
                if (res.ok) {
                  this.checkoutFeedback = {
                    ok: true,
                    text: `Order ${res.order.orderId} submitted (${res.order.status.replace(/_/g, " ")}).`,
                  };
                  this.navigate("/orders");
                } else {
                  this.checkoutFeedback = { ok: false, code: res.code, text: res.reason };
                  if (res.code === "QUOTE_CHANGED" || res.code === "STOCK_UNAVAILABLE") {
                    await this.refreshCatalogue();
                  } else {
                    this.render();
                  }
                }
              },
            }, [
              el("h2", { text: "1. Choose Nairobi Fulfilment" }),
              el("div", { class: "fulfilment-options" }, [
                this._fulfilmentCard("store_collection", "Store Collection", "KES 0 · Nairobi CBD", "Supports OTC & regulated"),
                this._fulfilmentCard("pickup_point", "Pickup Point", "KES 150-200 · 4 desks", "Affiliated Nairobi trustee"),
                this._fulfilmentCard("doorstep_delivery", "Doorstep Delivery", "KES 250-450 · Limited", "Supported Nairobi OTC only"),
              ]),
              this.checkoutForm.method === "pickup_point"
                ? el("label", { class: "field-label" }, [
                    "Nairobi Pickup Point",
                    el(
                      "select",
                      {
                        class: "input",
                        value: this.checkoutForm.pickupPointId,
                        onChange: (e) => {
                          this.checkoutForm.pickupPointId = e.target.value;
                          this.render();
                        },
                      },
                      FULFILMENT_CONFIG.pickupPoints.map((pp) =>
                        el("option", {
                          value: pp.id,
                          selected: pp.id === this.checkoutForm.pickupPointId,
                          text: `${pp.name} — ${formatKes(pp.feeKes)}`,
                        })
                      )
                    ),
                  ])
                : null,
              this.checkoutForm.method === "doorstep_delivery"
                ? el("label", { class: "field-label" }, [
                    "Nairobi Neighbourhood / Street Address",
                    el("input", {
                      type: "text",
                      class: "input",
                      placeholder: "e.g., Westlands, Kilimani, Karen (try 'Mombasa' to verify coverage error)",
                      value: this.checkoutForm.location,
                      onInput: (e) => {
                        this.checkoutForm.location = e.target.value;
                      },
                      onBlur: () => this.render(),
                    }),
                  ])
                : null,
              quote && !quote.ok
                ? el("div", { class: "notice notice-review form-stack" }, [
                    el("div", {}, [
                      el("strong", { class: "mono", text: `${quote.code}: ` }),
                      quote.reason,
                    ]),
                    el("div", { class: "hero-cta-row" }, [
                      el("button", {
                        type: "button",
                        class: "btn btn-outline btn-sm",
                        text: "Switch to Store Collection (KES 0)",
                        onClick: () => {
                          this.checkoutForm.method = "store_collection";
                          this.checkoutFeedback = null;
                          this.render();
                        },
                      }),
                      el("button", {
                        type: "button",
                        class: "btn btn-outline btn-sm",
                        text: "Use Nairobi Pickup Point",
                        onClick: () => {
                          this.checkoutForm.method = "pickup_point";
                          this.checkoutFeedback = null;
                          this.render();
                        },
                      }),
                    ]),
                  ])
                : null,
              el("hr"),
              el("h2", { text: "2. Customer & Handover Details" }),
              el("div", { class: "two-col" }, [
                el("label", { class: "field-label" }, [
                  "Full Name",
                  el("input", {
                    type: "text",
                    class: "input",
                    required: true,
                    placeholder: "e.g., Grace Wanjiku",
                    value: this.checkoutForm.customerName,
                    onInput: (e) => {
                      this.checkoutForm.customerName = e.target.value;
                    },
                  }),
                ]),
                el("label", { class: "field-label" }, [
                  "Contact Phone (Kenya)",
                  el("input", {
                    type: "tel",
                    class: "input",
                    required: true,
                    placeholder: "+254700000000",
                    value: this.checkoutForm.contactPhone,
                    onInput: (e) => {
                      this.checkoutForm.contactPhone = e.target.value;
                    },
                  }),
                ]),
              ]),
              cart.requiresProfessionalReview
                ? el("label", { class: "field-label" }, [
                    "Prescription / Veterinary Reference Note (Required for Regulated Items)",
                    el("textarea", {
                      class: "input",
                      rows: 3,
                      required: true,
                      placeholder: "Enter synthetic prescription ref or livestock details for /staff/review",
                      value: this.checkoutForm.reviewNote,
                      onInput: (e) => {
                        this.checkoutForm.reviewNote = e.target.value;
                      },
                    }),
                  ])
                : null,
              this.checkoutFeedback && !this.checkoutFeedback.ok
                ? el("div", { class: "notice notice-review" }, [
                    el("strong", { class: "mono", text: `${this.checkoutFeedback.code || "VALIDATION_ERROR"}: ` }),
                    this.checkoutFeedback.text,
                  ])
                : null,
              el("button", {
                type: "submit",
                class: "btn btn-primary btn-full btn-lg",
                disabled: this.submittingCheckout || !quote?.ok,
                text: this.submittingCheckout ? "Submitting…" :
                  cart.requiresProfessionalReview ? "Submit Order for Staff Review" : "Confirm Prototype Order",
              }),
            ]),
            el("aside", { class: "card sticky-panel form-stack" }, [
              el("h2", { text: "Authoritative Quote" }),
              ...cart.items.map((line) =>
                el("div", { class: "summary-row" }, [
                  el("span", { class: "muted-sm", text: `${line.name} × ${line.quantity}` }),
                  el("span", { class: "mono", text: formatKes(line.lineTotalKes) }),
                ])
              ),
              el("hr"),
              el("div", { class: "summary-row" }, [
                el("span", { class: "muted-sm", text: "Subtotal" }),
                el("span", { class: "mono", text: formatKes(cart.subtotalKes) }),
              ]),
              el("div", { class: "summary-row" }, [
                el("span", { class: "muted-sm", text: "Fulfilment Fee" }),
                el("span", { class: "mono", text: quote && quote.ok ? formatKes(quote.fulfilmentFeeKes) : "—" }),
              ]),
              el("div", { class: "summary-row" }, [
                el("strong", { text: "Total (KES)" }),
                el("strong", { class: "mono price-lg", text: quote && quote.ok ? formatKes(quote.totalKes) : formatKes(cart.subtotalKes) }),
              ]),
              cart.requiresProfessionalReview
                ? el("div", { class: "notice notice-review" }, [
                    el("strong", { text: "Staff Review Required: " }),
                    "Held in Pending Review until qualified staff decision on /staff/review.",
                  ])
                : null,
              el("p", {
                class: "muted-xs",
                text: "M-Pesa Daraja sandbox STK push & callback verification connect in Week 2. No real payment is charged.",
              }),
            ]),
          ]),
    ]);
  }

  _fulfilmentCard(method, title, subtitle, note) {
    const selected = this.checkoutForm.method === method;
    return el("button", {
      type: "button",
      class: `fulfilment-card ${selected ? "is-selected" : ""}`,
      onClick: () => {
        this.checkoutForm.method = method;
        this.checkoutFeedback = null;
        this.render();
      },
    }, [
      el("strong", { text: title }),
      el("span", { class: "mono muted-xs", text: subtitle }),
      el("span", { class: "muted-xs", text: note }),
    ]);
  }

  viewOrders() {
    const steps = ["Submitted", "Review", "Payment", "Preparing", "Handover"];
    return el("div", { class: "page-stack" }, [
      el("div", {}, [
        el("h1", { text: "Orders & Handover Tracking" }),
        el("p", { class: "muted-sm", text: "Track regulated review status, verified payment state, and handover codes." }),
      ]),
      this.checkoutFeedback && this.checkoutFeedback.ok
        ? el("div", { class: "notice notice-ok", text: this.checkoutFeedback.text })
        : null,
      this.ordersState === "loading"
        ? el("p", { text: "Loading orders…" })
        : this.ordersState === "error"
          ? el("button", { type: "button", class: "btn btn-outline", text: "Retry loading orders", onClick: () => this.refreshCatalogue() })
          : this.store.orders.length === 0
            ? el("p", { text: "No orders yet." })
            : null,
      ...this.store.orders.map((order) => {
        const activeStep = order.status === "pending_review" ? 1 : order.status === "awaiting_payment" ? 2 : 0;
        return el("article", { class: "card form-stack" }, [
          el("div", { class: "card-top" }, [
            el("div", { class: "row-gap" }, [
              el("strong", { class: "mono price", text: order.orderId }),
              el("span", {
                class: `badge ${order.status === "pending_review" ? "badge-review" : "badge-ok"}`,
                text: order.status.replace(/_/g, " ").toUpperCase(),
              }),
            ]),
            order.handoverCode
              ? el("span", { class: "mono handover-pill", text: `Handover: ${order.handoverCode}` })
              : null,
          ]),
          el("div", { class: "stepper" },
            steps.map((label, idx) =>
              el("span", { class: `step ${idx <= activeStep ? "is-done" : ""}`, text: `${idx + 1}. ${label}` })
            )
          ),
          el("dl", { class: "spec-list" }, [
            el("dt", { text: "Customer" }),
            el("dd", { text: `${order.customerName} (${order.contactPhone})` }),
            el("dt", { text: "Fulfilment" }),
            el("dd", { text: `${order.fulfilment.label} · ${order.fulfilment.eta}` }),
            el("dt", { text: "Authoritative Total" }),
            el("dd", { class: "mono", text: formatKes(order.totalKes) }),
          ]),
          order.reviewDecision
            ? el("p", { class: "muted-sm", text: `Review ${order.reviewStatus}: ${order.reviewDecision.note}` })
            : null,
          order.reviewExpiresAt && order.reviewStatus === "approved"
            ? el("p", { class: "muted-sm", text: `Approval expires ${new Date(order.reviewExpiresAt).toLocaleString()}` })
            : null,
          order.status === "pending_review"
            ? el("div", { class: "notice notice-review" }, [
                "Awaiting a staff decision.",
              ])
            : null,
        ]);
      }),
    ]);
  }

  viewAccount() {
    return el("div", { class: "page-stack" }, [
      el("h1", { text: "Customer Session & Preferences" }),
      el("div", { class: "card form-stack" }, [
        el("p", { class: "muted-sm", text: "Lightweight prototype session (authenticated customer sessions & OAuth scopes connect in Week 2/4)." }),
        el("dl", { class: "spec-list" }, [
          el("dt", { text: "Orders in session" }),
          el("dd", { class: "mono", text: String(this.store.orders.length) }),
          el("dt", { text: "Support escalations" }),
          el("dd", { class: "mono", text: String(this.store.supportTickets.length) }),
          el("dt", { text: "BYOK credentials" }),
          el("dd", { text: "Stored client-side in your browser runtime only; never sent to Wikisha servers." }),
        ]),
      ]),
    ]);
  }

  viewAiSettings() {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://wikisha.kwaix.dev";
    return el("div", { class: "page-stack" }, [
      el("div", {}, [
        el("h1", { text: "Interaction Modes & AI Settings" }),
        el("p", { class: "lead", text: STORE_INFO.tagline }),
      ]),
      el("div", { class: "three-col" }, [
        el("article", { class: "card form-stack" }, [
          el("span", { class: "badge badge-ok", text: "Inference: Nobody · On Wikisha" }),
          el("h2", { text: "01. Traditional Shopping" }),
          el("p", { class: "muted-sm", text: "Conventional browsing, search, cart, checkout, and order tracking with zero AI calls." }),
        ]),
        el("article", { class: "card form-stack" }, [
          el("span", { class: "badge badge-ok", text: "Inference: Wikisha · On Wikisha" }),
          el("h2", { text: "02. Wikisha AI" }),
          el("p", { class: "muted-sm", text: "Company-managed local inference + secured cloud fallback via publisher_funded router (deploys Week 4)." }),
        ]),
        el("article", { class: "card card-emphasis form-stack" }, [
          el("span", { class: "badge badge-ok", text: "Inference: Customer · On Wikisha" }),
          el("h2", { text: "03. Personal AI (BYOK / BYOM)" }),
          el("p", { class: "muted-sm", text: "Bring your own compatible provider/model inside Wikisha's browser runtime. Credentials never touch Wikisha servers." }),
          el("button", {
            type: "button",
            class: "btn btn-primary",
            text: "Open Ask AI & BYOK Settings",
            onClick: () => this.toggleAiPanel(true),
          }),
        ]),
      ]),
      el("section", { class: "card form-stack" }, [
        el("span", { class: "badge badge-ok", text: "Inference: External / Customer · External Environment" }),
        el("h2", { text: "04. External AI (Peer Agentic Websites & Remote MCP)" }),
        el("div", { class: "two-col" }, [
          el("div", { class: "inset-box form-stack" }, [
            el("strong", { text: "Peer Agentic Websites (Live in Week 1)" }),
            el("p", { class: "muted-sm", text: "External sites run Wikisha's portable network JSON in their visitor's browser with strictly public read-only bridge actions." }),
            el("div", { class: "mono code-pill", text: `${origin}/agent-manifest.json` }),
            el("div", { class: "mono code-pill", text: `${origin}/wikisha` }),
          ]),
          el("div", { class: "inset-box form-stack" }, [
            el("strong", { text: "Remote MCP & External Consent (Weeks 2-4)" }),
            el("p", { class: "muted-sm", text: "Scoped external writes require explicit customer consent and server-side token validation." }),
            el("a", { href: "/authorize", "data-route": "/authorize", class: "btn btn-outline btn-sm", text: "Preview /authorize Consent Screen" }),
          ]),
        ]),
      ]),
      el("section", { class: "card form-stack" }, [
        el("h2", { text: "Interaction Boundaries" }),
        el("table", { class: "clean-table" }, [
          el("thead", {}, [
            el("tr", {}, [
              el("th", { text: "Mode" }),
              el("th", { text: "Who manages inference?" }),
              el("th", { text: "Where interaction occurs" }),
              el("th", { text: "Business & safety rules" }),
            ]),
          ]),
          el("tbody", {}, [
            el("tr", {}, [el("td", { text: "01 Traditional" }), el("td", { text: "None" }), el("td", { text: "On Wikisha" }), el("td", { text: "Authoritative API + /staff/review" })]),
            el("tr", {}, [el("td", { text: "02 Wikisha AI" }), el("td", { text: "Wikisha (local + fallback)" }), el("td", { text: "On Wikisha" }), el("td", { text: "Identical rules" })]),
            el("tr", {}, [el("td", { text: "03 Personal AI" }), el("td", { text: "Customer (BYOK/BYOM)" }), el("td", { text: "On Wikisha" }), el("td", { text: "Identical rules" })]),
            el("tr", {}, [el("td", { text: "04 External AI" }), el("td", { text: "External / Customer" }), el("td", { text: "Peer site / External app" }), el("td", { text: "Identical rules + scoped access" })]),
          ]),
        ]),
      ]),
    ]);
  }

  viewAuthorize() {
    return el("div", { class: "page-stack" }, [
      el("div", { class: "card auth-card form-stack" }, [
        el("span", { class: "badge badge-ok", text: "Mode 04 · External AI Consent Preview" }),
        el("h1", { text: "Authorize External AI Access" }),
        el("p", { class: "muted-sm", text: "An external AI client can request scoped access to read catalogue/fulfilment or manage your cart. Administrative and /staff/review permissions are never granted." }),
        el("div", { class: "notice notice-review" }, [
          "Wikisha validates every action server-side. Regulated medicines still require qualified professional review before handover.",
        ]),
        el("a", { href: "/ai-settings", "data-route": "/ai-settings", class: "btn btn-outline", text: "Back to AI Settings" }),
      ]),
    ]);
  }

  viewAboutSupport() {
    let topic = "pharmacist_enquiry";
    let orderId = "";
    let message = "";

    return el("div", { class: "page-stack" }, [
      el("h1", { text: "About Wikisha & Customer Support" }),
      el("div", { class: "two-col" }, [
        el("div", { class: "card form-stack" }, [
          el("h2", { text: "Business Identity & Prototype Notice" }),
          el("p", { class: "muted-sm", text: STORE_INFO.disclaimer }),
          el("dl", { class: "spec-list" }, [
            el("dt", { text: "Counter Address" }),
            el("dd", { text: STORE_INFO.address }),
            el("dt", { text: "Contact" }),
            el("dd", { class: "mono", text: `${STORE_INFO.contactEmail} · ${STORE_INFO.contactPhone}` }),
            el("dt", { text: "Operating Hours" }),
            el("dd", { text: STORE_INFO.hours.map((h) => `${h.days}: ${h.open}-${h.close} EAT`).join(" | ") }),
          ]),
        ]),
        el("form", {
          class: "card form-stack",
          onSubmit: (e) => {
            e.preventDefault();
            const res = this.store.requestSupport({ topic, orderId, message });
            this.supportFeedback = res.ok
              ? { ok: true, text: `Ticket ${res.ticket.ticketId} queued for human staff follow-up.` }
              : { ok: false, text: res.reason };
            this.render();
          },
        }, [
          el("h2", { text: "Escalate to a Human / Support" }),
          el("label", { class: "field-label" }, [
            "Topic",
            el("select", { class: "input", onChange: (e) => { topic = e.target.value; } }, [
              el("option", { value: "pharmacist_enquiry", text: "Pharmacist Enquiry" }),
              el("option", { value: "veterinary_enquiry", text: "Veterinary Enquiry" }),
              el("option", { value: "order_issue", text: "Order Issue" }),
              el("option", { value: "fulfilment", text: "Nairobi Fulfilment" }),
              el("option", { value: "general", text: "General Support" }),
            ]),
          ]),
          el("label", { class: "field-label" }, [
            "Order ID (Optional)",
            el("input", { type: "text", class: "input", placeholder: "ORD-2026-4108", onInput: (e) => { orderId = e.target.value; } }),
          ]),
          el("label", { class: "field-label" }, [
            "Message",
            el("textarea", { class: "input", rows: 4, required: true, placeholder: "Describe your question or issue…", onInput: (e) => { message = e.target.value; } }),
          ]),
          this.supportFeedback
            ? el("div", { class: `notice ${this.supportFeedback.ok ? "notice-ok" : "notice-review"}`, text: this.supportFeedback.text })
            : null,
          el("button", { type: "submit", class: "btn btn-primary", text: "Send Support Request" }),
        ]),
      ]),
    ]);
  }
}

export const ui = new WikishaUI(App.page);

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => ui.mount());
  } else {
    ui.mount();
  }
}
