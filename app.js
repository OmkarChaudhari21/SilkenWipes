"use strict";

const siteFooter = document.querySelector(".site-footer");
if (siteFooter && "ResizeObserver" in window) {
  const footerObserver = new ResizeObserver(() => {
    document.documentElement.style.setProperty("--footer-height", `${siteFooter.getBoundingClientRect().height}px`);
  });
  footerObserver.observe(siteFooter, { box: "border-box" });
}

const cafeVideo = document.querySelector("#cafe-reset-video");
const cafePlayback = document.querySelector("#cafe-demo-playback");
const cafeChapters = [...document.querySelectorAll(".cafe-demo-chapters button")]
  .map((button) => ({ button, start: Number(button.dataset.time) }));

function updateCafePlayback() {
  cafePlayback.textContent = cafeVideo.paused ? "Play video" : "Pause video";
}

if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  cafeVideo.autoplay = false;
  cafeVideo.pause();
}
cafePlayback.hidden = false;
cafeVideo.controls = false;
updateCafePlayback();
cafeVideo.addEventListener("play", updateCafePlayback);
cafeVideo.addEventListener("pause", updateCafePlayback);
cafePlayback.addEventListener("click", () => {
  if (cafeVideo.paused) cafeVideo.play().catch(() => {});
  else cafeVideo.pause();
});

function updateCafeChapter() {
  const active = cafeChapters.findLast((chapter) => cafeVideo.currentTime >= chapter.start);
  for (const chapter of cafeChapters) {
    chapter.button.setAttribute("aria-pressed", String(chapter === active));
  }
}

for (const { button, start } of cafeChapters) {
  button.addEventListener("click", () => {
    cafeVideo.currentTime = start;
    updateCafeChapter();
    cafeVideo.play().catch(() => {});
  });
}
cafeVideo.addEventListener("timeupdate", updateCafeChapter);

const factoryTour = document.querySelector("#factory-tour");
const factoryTabs = [...factoryTour.querySelectorAll('[role="tab"]')];
const factoryPanels = factoryTabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));
const factoryMeter = factoryTour.querySelectorAll(".factory-meter i");
const factoryPosition = document.querySelector("#factory-position");
const factoryBack = document.querySelector("#factory-back");
const factoryNext = document.querySelector("#factory-next");
const factoryLastStage = factoryTabs.length - 1;
let factoryStage = 0;

function showFactoryStage(index, moveFocus = false) {
  factoryStage = index;
  factoryTabs.forEach((tab, position) => {
    const selected = position === index;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    factoryPanels[position].hidden = !selected;
    factoryMeter[position].classList.toggle("is-reached", position <= index);
  });
  factoryPosition.textContent = `Step ${index + 1} of ${factoryTabs.length}`;
  factoryBack.disabled = index === 0;
  factoryNext.textContent = index === factoryLastStage ? "Restart tour" : "Next step";

  if (moveFocus) factoryTabs[index].focus();
}

factoryTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => showFactoryStage(index));
  tab.addEventListener("keydown", (event) => {
    let next;
    switch (event.key) {
      case "ArrowLeft":
        next = index === 0 ? factoryLastStage : index - 1;
        break;
      case "ArrowRight":
        next = index === factoryLastStage ? 0 : index + 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = factoryLastStage;
        break;
      default:
        return;
    }
    event.preventDefault();
    showFactoryStage(next, true);
  });
});

factoryBack.addEventListener("click", () => {
  showFactoryStage(factoryStage - 1);
  if (factoryBack.disabled) factoryNext.focus();
});
factoryNext.addEventListener("click", () => {
  showFactoryStage(factoryStage === factoryLastStage ? 0 : factoryStage + 1);
});

let factorySwipe = null;
for (const photo of factoryTour.querySelectorAll(".factory-photo")) {
  photo.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.pointerType === "mouse") return;
    factorySwipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    photo.setPointerCapture(event.pointerId);
  });
  photo.addEventListener("pointerup", (event) => {
    if (event.pointerId !== factorySwipe?.id) return;
    const dx = event.clientX - factorySwipe.x;
    const dy = event.clientY - factorySwipe.y;
    factorySwipe = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    const next = factoryStage + (dx < 0 ? 1 : -1);
    if (next >= 0 && next <= factoryLastStage) showFactoryStage(next);
  });
  photo.addEventListener("lostpointercapture", (event) => {
    if (event.pointerId === factorySwipe?.id) factorySwipe = null;
  });
}

showFactoryStage(factoryStage);

const quote = new Map();
const maxQuoteQuantity = 99999;
const dialog = document.querySelector("#quote-dialog");
const form = document.querySelector("#quote-form");
const quoteItems = document.querySelector("#quote-items");
const emptyQuote = document.querySelector("#empty-quote");
const quoteStatus = document.querySelector("#quote-status");
const quoteProduct = document.querySelector("#quote-product");
const products = new Map([...quoteProduct.options]
  .filter((option) => option.value)
  .map((option) => [option.value, { name: option.textContent, unit: option.dataset.unit }]));
const pluralUnits = { pack: "packs", cover: "covers", box: "boxes", roll: "rolls" };
const businessType = document.querySelector("#business-type");
const review = document.querySelector("#quote-review");
const supply = document.querySelector("#supply");
const heading = document.querySelector("#quote-title");
const closeQuote = document.querySelector("#close-quote");
const whatsappLink = document.querySelector("#whatsapp-link");
const whatsappDestination = new URL(whatsappLink.href);
const emailLink = document.querySelector("#email-link");
const emailDestination = emailLink.getAttribute("href");
const quoteCounters = [...document.querySelectorAll(".quote-count")].map((counter) => ({
  counter,
  link: counter.parentElement,
  label: counter.previousElementSibling.textContent,
}));
const enquiryEndpoint = form.dataset.enquiryApi === "/api/whatsapp-enquiry" ? "/api/whatsapp-enquiry" : null;
const quoteContact = document.querySelector("#quote-contact");
const quotePhone = form.elements.phone;
const submitEnquiry = document.querySelector("#submit-enquiry");
const emailEnquiry = document.querySelector("#email-enquiry");
const previewEnquiry = document.querySelector("#preview-enquiry");
const sendReviewedEnquiry = document.querySelector("#send-reviewed-enquiry");
const editEnquiry = document.querySelector("#edit-enquiry");
const reviewHelp = document.querySelector("#quote-review-help");
const feedback = document.querySelector("#enquiry-feedback");
const receipt = document.querySelector("#quote-receipt");
let directSendAvailable = false;
let sendingEnquiry = false;
let reviewedEnquiry;
const quoteSources = new Map([
  ["ig", "Instagram"],
  ["instagram", "Instagram"],
  ["fb", "Facebook"],
  ["facebook", "Facebook"],
]);
const campaignSource = new URLSearchParams(window.location.search).get("utm_source")?.trim().toLowerCase();
const quoteSource = quoteSources.get(campaignSource) ?? "Website";
let quoteReference;

if (enquiryEndpoint && ["http:", "https:"].includes(window.location.protocol)) {
  fetch(enquiryEndpoint, { cache: "no-store", mode: "same-origin", redirect: "error", credentials: "omit" })
    .then((response) => response.ok ? response.json() : null)
    .then((configuration) => {
      if (configuration?.available !== true) return;
      directSendAvailable = true;
      quoteContact.hidden = false;
      quotePhone.disabled = false;
      quotePhone.required = true;
      document.querySelector("#submit-enquiry-label").textContent = "Send on WhatsApp";
    })
    .catch(() => {});
}

const filterButtons = document.querySelectorAll(".catalogue-filters button");
const productCards = document.querySelectorAll("#product-recommendations .product");
const quantityTemplate = document.querySelector("#catalogue-quantity-template").content.firstElementChild;
const catalogueControls = [...document.querySelectorAll(".js-add")].map((button) => {
  const stepper = quantityTemplate.cloneNode(true);
  button.after(stepper);
  return {
    button,
    select: button.dataset.productSelect ? document.getElementById(button.dataset.productSelect) : null,
    stepper,
    minus: stepper.querySelector(".quantity-minus"),
    value: stepper.querySelector(".quantity-value"),
    plus: stepper.querySelector(".quantity-plus"),
  };
});
const finderStatus = document.querySelector("#finder-status");

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    const category = button.dataset.category;
    filterButtons.forEach((choice) => choice.setAttribute("aria-pressed", String(choice === button)));

    let visibleCount = 0;
    for (const card of productCards) {
      card.hidden = category !== "all" && card.dataset.category !== category;
      if (!card.hidden) visibleCount++;
    }
    finderStatus.textContent = `${visibleCount} ${visibleCount === 1 ? "product" : "products"} shown.`;
  });
}

function catalogueProductKey({ button, select }) {
  return select?.value ?? button.dataset.product;
}

function updateCatalogueQuantity(entry) {
  const key = catalogueProductKey(entry);
  const name = products.get(key).name;
  const quantity = quote.get(key) ?? 0;
  entry.button.hidden = quantity > 0;
  entry.button.setAttribute("aria-label", `Add to quote — ${name}`);
  entry.stepper.hidden = quantity === 0;
  entry.stepper.setAttribute("aria-label", `Quote quantity for ${name}`);
  entry.minus.setAttribute("aria-label", `Decrease quantity of ${name}`);
  entry.plus.setAttribute("aria-label", `Increase quantity of ${name}`);
  entry.plus.disabled = quantity === maxQuoteQuantity;
  entry.value.textContent = quantity;
}

function renderQuoteSummary() {
  let count = 0;
  for (const quantity of quote.values()) count += quantity;
  for (const { counter, link, label } of quoteCounters) {
    counter.textContent = count > 99 ? "99+" : count;
    link.setAttribute("aria-label", `${label}, ${count} ${count === 1 ? "item" : "items"}`);
  }
  catalogueControls.forEach(updateCatalogueQuantity);
}

function renderQuote() {
  renderQuoteSummary();
  emptyQuote.hidden = quote.size > 0;
  quoteItems.hidden = quote.size === 0;
  quoteItems.replaceChildren();

  for (const [key, quantity] of quote) {
    const item = document.createElement("li");
    item.className = "quote-item";

    const name = document.createElement("span");
    const product = products.get(key);
    name.textContent = product.name;

    const amount = document.createElement("input");
    amount.type = "number";
    amount.inputMode = "numeric";
    amount.min = "1";
    amount.max = String(maxQuoteQuantity);
    amount.required = true;
    amount.value = quantity;
    amount.setAttribute("aria-label", `${product.name}, quantity in ${pluralUnits[product.unit]}`);
    const quantityField = document.createElement("label");
    quantityField.className = "quote-quantity";
    const unit = document.createElement("span");
    unit.textContent = pluralUnits[product.unit];
    quantityField.append(amount, unit);
    amount.addEventListener("input", () => {
      if (amount.validity.valid) {
        quote.set(key, amount.valueAsNumber);
        renderQuoteSummary();
      }
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${product.name}`);
    remove.addEventListener("click", () => {
      setQuoteQuantity(key, 0);
      quoteProduct.focus();
    });

    item.append(name, quantityField, remove);
    quoteItems.append(item);
  }
}

function setQuoteQuantity(key, quantity) {
  const product = products.get(key);
  if (!product) return;
  if (quantity > 0) quote.set(key, quantity);
  else quote.delete(key);
  renderQuote();
  const unit = quantity === 1 ? product.unit : pluralUnits[product.unit];
  quoteStatus.textContent = quantity > 0
    ? `${product.name}. ${quantity} ${unit} in your quote.`
    : `${product.name} removed from your quote.`;
}

function addProduct(key, increment = false) {
  const current = quote.get(key) ?? 0;
  setQuoteQuantity(key, Math.min(maxQuoteQuantity, increment ? current + 1 : current || 1));
}

function clearDraftLinks() {
  whatsappLink.href = whatsappDestination.href;
  emailLink.href = emailDestination;
  document.querySelector("#message-preview").textContent = "";
  reviewedEnquiry = undefined;
}

// Keep the cart, but discard contact details when the visitor leaves the page.
window.addEventListener("pagehide", () => {
  clearDraftLinks();
  for (const input of [form.elements.business, form.elements.location, quotePhone, form.elements.notes, form.elements.neededBy]) {
    input.value = "";
    input.setCustomValidity("");
  }
  quoteReference = undefined;
  if (dialog.open) dialog.close();
});
dialog.addEventListener("close", () => { if (!dialog.open) clearDraftLinks(); });

function showQuoteForm() {
  clearDraftLinks();
  heading.textContent = supply.value === "Sample request" ? "Request a sample" : "Your quote";
  form.hidden = false;
  review.hidden = true;
  feedback.hidden = true;
  receipt.hidden = true;
}

function openQuote(type) {
  if (type) supply.value = type;
  showQuoteForm();
  if (!dialog.open) dialog.showModal();
  closeQuote.focus();
}

document.querySelectorAll(".js-quote").forEach((button) => {
  button.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (supply.value === "Sample request") supply.value = "Bulk quote";
    openQuote();
  });
});

for (const entry of catalogueControls) {
  entry.button.addEventListener("click", () => {
    addProduct(catalogueProductKey(entry), true);
    entry.plus.focus({ preventScroll: true });
  });
  entry.plus.addEventListener("click", () => addProduct(catalogueProductKey(entry), true));
  entry.minus.addEventListener("click", () => {
    const key = catalogueProductKey(entry);
    setQuoteQuantity(key, (quote.get(key) ?? 0) - 1);
    if (entry.stepper.hidden) entry.button.focus({ preventScroll: true });
  });
  entry.select?.addEventListener("change", () => updateCatalogueQuantity(entry));
}
renderQuote();

document.querySelectorAll(".js-sample").forEach((button) => {
  button.addEventListener("click", () => {
    addProduct("soft-facial-27x27-100");
    openQuote("Sample request");
  });
});

quoteProduct.addEventListener("change", () => {
  addProduct(quoteProduct.value, true);
  quoteProduct.value = "";
});
supply.addEventListener("change", showQuoteForm);
closeQuote.addEventListener("click", () => dialog.close());

let pressedBackdrop = false;
dialog.addEventListener("pointerdown", (event) => { pressedBackdrop = event.target === dialog; });
dialog.addEventListener("click", (event) => {
  if (pressedBackdrop && event.target === dialog && !sendingEnquiry) dialog.close();
  pressedBackdrop = false;
});
dialog.addEventListener("cancel", (event) => {
  if (sendingEnquiry) event.preventDefault();
});

for (const input of [form.elements.business, form.elements.location, quotePhone]) {
  input.addEventListener("input", () => input.setCustomValidity(""));
}

function setEnquiryPending(pending) {
  sendingEnquiry = pending;
  for (const control of [submitEnquiry, emailEnquiry, previewEnquiry, sendReviewedEnquiry, editEnquiry, closeQuote]) {
    control.disabled = pending;
  }
}

async function sendEnquiry(enquiry) {
  if (sendingEnquiry) return;
  setEnquiryPending(true);
  feedback.hidden = false;
  feedback.textContent = "Submitting your enquiry…";

  try {
    const response = await fetch(enquiryEndpoint, {
      method: "POST",
      mode: "same-origin",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(enquiry),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (!response.ok || result.status !== "accepted") {
      if (result.status === "not_sent") quoteReference = undefined;
      throw new Error("Enquiry not confirmed");
    }

    quoteReference = undefined;
    clearDraftLinks();
    form.hidden = true;
    review.hidden = true;
    feedback.hidden = true;
    receipt.hidden = false;
    document.querySelector("#receipt-reference").textContent = `Reference: ${enquiry.reference}`;
    document.querySelector("#receipt-title").focus();
  } catch {
    showQuoteReview(enquiry, false);
    feedback.hidden = false;
    feedback.textContent = "We couldn’t confirm your enquiry. You can send it from your WhatsApp chat or by email.";
  } finally {
    setEnquiryPending(false);
  }
}

function showQuoteReview(enquiry, canSendDirect = directSendAvailable) {
  reviewedEnquiry = enquiry;
  form.hidden = true;
  review.hidden = false;
  sendReviewedEnquiry.hidden = !canSendDirect;
  whatsappLink.hidden = canSendDirect;
  reviewHelp.textContent = canSendDirect
    ? "Send this enquiry on WhatsApp or open an email draft."
    : "Open WhatsApp or an email draft with these details.";
  document.querySelector("#review-title").focus();
}

sendReviewedEnquiry.addEventListener("click", () => sendEnquiry(reviewedEnquiry));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (sendingEnquiry) return;
  const byEmail = event.submitter === emailEnquiry;
  const previewOnly = event.submitter === previewEnquiry;
  const needsWhatsAppNumber = directSendAvailable && !byEmail && !previewOnly;
  const details = new FormData(form);
  const business = details.get("business").trim();
  const location = details.get("location").trim();
  const neededBy = details.get("neededBy");
  const notes = details.get("notes").trim();
  const digits = quotePhone.value.trim().replace(/[\s().-]/g, "");
  const validPhone = /^\+?[1-9][0-9]{9,14}$/.test(digits);
  const phone = /^\d{10}$/.test(digits) ? `+91${digits}` : `+${digits.replace(/^\+/, "")}`;

  if (!business) form.elements.business.setCustomValidity("Enter your business name.");
  if (!location) form.elements.location.setCustomValidity("Enter a delivery city or PIN code.");
  if (needsWhatsAppNumber && !validPhone) {
    quotePhone.setCustomValidity("Enter a WhatsApp number, including the country code for numbers outside India.");
  }
  const phoneWasDisabled = quotePhone.disabled;
  quotePhone.disabled = phoneWasDisabled || !needsWhatsAppNumber;
  const validEnquiry = form.reportValidity();
  quotePhone.disabled = phoneWasDisabled;
  if (!validEnquiry) return;

  if (!quoteReference) {
    const code = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7, "0");
    quoteReference = `SW-${code}`;
  }

  const text = [
    "Hi Silken Wipes, I would like to make an enquiry.",
    "",
    `Website reference: ${quoteReference}`,
    `Source: ${quoteSource}`,
    `Enquiry type: ${supply.value}`,
    `Business: ${business}`,
    `Delivery city or PIN code: ${location}`,
  ];

  if (businessType.value) text.push(`Business type: ${businessType.selectedOptions[0].textContent}`);
  if (quote.size) {
    text.push("", "Products:");
    for (const [key, quantity] of quote) {
      const product = products.get(key);
      text.push(`• ${product.name} — ${quantity} ${quantity === 1 ? product.unit : pluralUnits[product.unit]}`);
    }
  }
  if (neededBy) text.push(`Needed by: ${neededBy}`);
  if (notes) text.push(`Notes: ${notes}`);
  if (!quote.size && !notes) text.push("Please help me choose products for my business.");

  const subject = encodeURIComponent(`Silken Wipes enquiry ${quoteReference}`);
  const emailBody = encodeURIComponent(text.join("\n").replace(/\r?\n/g, "\r\n"));
  emailLink.href = `${emailDestination}?subject=${subject}&body=${emailBody}`;

  if (directSendAvailable && validPhone && !byEmail) text.push(`Reply on WhatsApp: ${phone}`);
  const message = text.join("\n");
  document.querySelector("#message-preview").textContent = message;
  const draftUrl = new URL(whatsappDestination);
  draftUrl.searchParams.set("text", message);
  whatsappLink.href = draftUrl;
  const enquiry = {
    reference: quoteReference,
    source: quoteSource,
    type: supply.value,
    business,
    location,
    businessType: businessType.value,
    phone,
    products: [...quote],
    neededBy,
    notes,
  };

  if (byEmail) {
    showQuoteReview(enquiry, false);
    reviewHelp.textContent = `Send the draft from your email app to ${emailDestination.slice("mailto:".length)}.`;
    emailLink.click();
  } else if (previewOnly) {
    showQuoteReview(enquiry, directSendAvailable && validPhone);
  } else if (directSendAvailable) {
    sendEnquiry(enquiry);
  } else {
    showQuoteReview(enquiry);
    whatsappLink.click();
  }
});

editEnquiry.addEventListener("click", () => {
  showQuoteForm();
  quoteProduct.focus();
});
