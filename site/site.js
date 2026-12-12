// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.
// Adapted from cognizant-ai-labs/agentic-web (Apache-2.0).
//
// Mounts the Open Agentic Web browser runtime into #agent-app on Wikisha's SPA.
// Provides a tailored human-readable confirmation dialog for irreversible order submission.

import { App } from "./app.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING =
    "Welcome to Wikisha (fictional Nairobi pharmacy & agrovet prototype). I can search our synthetic catalogue, check stock, manage your cart, verify Nairobi fulfilment coverage, quote totals in KES, and prepare a prototype order. I never diagnose, prescribe, or approve regulated items.";

  static DIALOGS = {
    confirm_order: {
      title: "Confirm this Wikisha prototype order?",
      sentence:
        "Review the authoritative items, Nairobi fulfilment fee, and review status below. This is a fictional prototype: no real medicines are dispensed and no real payment is charged.",
      confirm: "Confirm prototype order",
      decline: "Keep editing cart",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));

      const needsKey =
        !booted.engine.mockLLM &&
        !booted.engine.publisherFunded &&
        (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (status) {
        status.textContent = needsKey
          ? "Mode 03 BYOK ready: add your provider key in AI model settings below, or browse manually in Mode 01."
          : "Wikisha AI runtime connected to this storefront.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent =
          "The AI assistant could not load. Mode 01 manual browsing, cart, and checkout remain fully available.";
      }
      console.error("Wikisha assistant startup failed", error);
      return null;
    }
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not build Wikisha confirmation details", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action !== "confirm_order") {
      return {};
    }
    const check = App.page.validateOrderDraft(args || {});
    if (!check.ok) {
      return { refusal: check.reason };
    }
    const { quote, customerName, contactPhone, reviewNote } = check;
    const summaryLines = quote.items.map((i) => `${i.name} × ${i.quantity} (KES ${i.lineTotalKes})`).join("; ");
    const details = {
      Customer: `${customerName} (${contactPhone})`,
      Items: summaryLines,
      Fulfilment: `${quote.fulfilment.label} — KES ${quote.fulfilmentFeeKes}`,
      "Authoritative Total": `KES ${quote.totalKes}`,
      "Review Gate": quote.requiresProfessionalReview
        ? "Held in Pending Review until qualified staff approval on /staff/review"
        : "No regulated items",
    };
    if (reviewNote) {
      details["Review Note"] = reviewNote;
    }
    return details;
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";

    const heading = document.createElement("h2");
    heading.textContent = content.title;
    heading.tabIndex = -1;
    dialog.appendChild(heading);

    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.appendChild(sentence);

    const entries = Object.entries(content.details || {}).filter(([k]) => k !== "refusal");
    if (entries.length > 0) {
      const dl = document.createElement("dl");
      for (const [label, value] of entries) {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = String(value);
        dl.append(dt, dd);
      }
      dialog.appendChild(dl);
    }

    const more = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Inspect exact tool call";
    const pre = document.createElement("pre");
    pre.textContent = content.exact;
    more.append(summary, pre);
    dialog.appendChild(more);

    let done = false;
    const finish = (accepted) => {
      if (done) return;
      done = true;
      dialog.remove();
      resolve(accepted);
    };

    const actions = document.createElement("div");
    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "btn btn-primary";
    confirmBtn.textContent = content.confirm;
    confirmBtn.addEventListener("click", () => finish(true));

    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.className = "assistant-decline";
    declineBtn.textContent = content.decline;
    declineBtn.addEventListener("click", () => finish(false));

    actions.append(confirmBtn, declineBtn);
    dialog.appendChild(actions);

    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      finish(false);
    });
    dialog.addEventListener("close", () => finish(false));

    document.body.appendChild(dialog);
    dialog.showModal();
    heading.focus();
  }

  static keepFocusInChat() {
    const input = document.querySelector("#agent-app textarea, #agent-app input[type='text']");
    if (input) input.focus();
  }
}

if (typeof document !== "undefined" && document.querySelector("#agent-app")) {
  AssistantMount.start();
}
