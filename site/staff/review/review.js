// Copyright 2026 Wisdom Kinoti (KWAIX)
// Licensed under the Apache License, Version 2.0.

const loginPanel = document.querySelector("#login-panel");
const queuePanel = document.querySelector("#queue-panel");
const queueList = document.querySelector("#queue-list");
const signOut = document.querySelector("#sign-out");
const status = document.querySelector("#status");
const loginForm = document.querySelector("#login-form");

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function request(path, data) {
  try {
    const response = await fetch(path, data === undefined ? { cache: "no-store" } : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return await response.json();
  } catch {
    return { ok: false, code: "SERVICE_UNAVAILABLE", reason: "Could not reach the review service." };
  }
}

async function load() {
  status.textContent = "Loading…";
  const result = await request("/api/staff/reviews");
  if (!result.ok) {
    loginPanel.hidden = false;
    queuePanel.hidden = true;
    signOut.hidden = true;
    status.textContent = result.code === "STAFF_SIGN_IN_REQUIRED" ? "" : result.reason;
    return;
  }
  loginPanel.hidden = true;
  queuePanel.hidden = false;
  signOut.hidden = false;
  document.querySelector("#reviewer").textContent = `Signed in as ${result.reviewer}`;
  queueList.replaceChildren();
  status.textContent = "";
  if (!result.orders.length) {
    queueList.append(element("p", "No orders awaiting review.", "muted-sm"));
    return;
  }
  for (const order of result.orders) {
    const card = element("article", "", "card form-stack");
    card.append(element("h2", order.orderId));
    card.append(element("p", `${order.customerName} · ${order.contactPhone}`));
    const items = element("ul");
    for (const item of order.items) {
      items.append(element("li", `${item.name} × ${item.quantity} · ${item.classificationLabel}`));
    }
    card.append(items);
    card.append(element("p", `Collection: ${order.fulfilment.label} · KES ${order.totalKes}`));
    card.append(element("p", `Customer reference: ${order.reviewNote || "None"}`));
    const form = element("form", "", "form-stack");
    const label = element("label", "Decision note", "field-label");
    const note = document.createElement("textarea");
    note.className = "input";
    note.required = true;
    note.maxLength = 500;
    note.rows = 3;
    label.append(note);
    form.append(label);
    const buttons = element("div", "", "row-gap");
    for (const [decision, caption, style] of [
      ["approve", "Approve for payment", "btn btn-primary"],
      ["reject", "Reject order", "btn btn-outline"],
    ]) {
      const button = element("button", caption, style);
      button.type = "submit";
      button.value = decision;
      buttons.append(button);
    }
    form.append(buttons);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const decision = event.submitter?.value;
      for (const button of form.querySelectorAll("button")) button.disabled = true;
      const answer = await request("/api/staff/reviews/decision", {
        orderId: order.orderId, decision, note: note.value,
      });
      if (answer.ok) {
        await load();
        status.textContent = decision === "approve" ? "Order approved." : "Order rejected.";
      } else {
        for (const button of form.querySelectorAll("button")) button.disabled = false;
        status.textContent = answer.reason;
      }
    });
    card.append(form);
    queueList.append(card);
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = loginForm.querySelector("button");
  button.disabled = true;
  const password = loginForm.elements.password.value;
  const result = await request("/api/staff/login", { password });
  loginForm.reset();
  button.disabled = false;
  if (result.ok) await load();
  else status.textContent = result.reason;
});

signOut.addEventListener("click", async () => {
  await request("/api/staff/logout", {});
  await load();
});
document.querySelector("#refresh").addEventListener("click", load);
load();
