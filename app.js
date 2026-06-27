const STORAGE_KEY = "offline-cambio-rates-v1";
const RATES_API_URL = "https://open.er-api.com/v6/latest/EUR";

const currencies = {
  EUR: { label: "EUR", locale: "it-IT", fractionDigits: 2 },
  USD: { label: "USD", locale: "en-US", fractionDigits: 2 },
  MGA: { label: "MGA", locale: "fr-MG", fractionDigits: 0 }
};

const fallbackRates = {
  eurUsd: "",
  eurMga: "",
  updatedAt: ""
};

const fields = {
  amount: document.querySelector("#amount"),
  from: document.querySelector("#from-currency"),
  to: document.querySelector("#to-currency"),
  result: document.querySelector("#result strong"),
  status: document.querySelector("#rate-status"),
  eurUsd: document.querySelector("#eur-usd-rate"),
  eurMga: document.querySelector("#eur-mga-rate"),
  save: document.querySelector("#save-rates"),
  update: document.querySelector("#update-rates"),
  feedback: document.querySelector("#save-feedback"),
  swap: document.querySelector("#swap-button")
};

let rates = loadRates();

function parseNumber(value) {
  if (typeof value !== "string") {
    return Number.NaN;
  }

  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  return normalized === "" ? Number.NaN : Number(normalized);
}

function formatNumber(value, currency) {
  const config = currencies[currency];

  return new Intl.NumberFormat(config.locale, {
    minimumFractionDigits: config.fractionDigits,
    maximumFractionDigits: config.fractionDigits
  }).format(value);
}

function loadRates() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...fallbackRates, ...saved };
  } catch {
    return { ...fallbackRates };
  }
}

function saveRates() {
  const eurUsd = parseNumber(fields.eurUsd.value);
  const eurMga = parseNumber(fields.eurMga.value);

  if (!Number.isFinite(eurUsd) || eurUsd <= 0 || !Number.isFinite(eurMga) || eurMga <= 0) {
    fields.feedback.textContent = "Inserisci due tassi validi maggiori di zero.";
    fields.feedback.classList.add("is-warning");
    return;
  }

  rates = {
    eurUsd: String(eurUsd),
    eurMga: String(eurMga),
    updatedAt: new Date().toISOString()
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(rates));
  fields.feedback.textContent = "Tassi salvati sul telefono.";
  fields.feedback.classList.remove("is-warning");
  render();
}

async function updateRatesOnline() {
  fields.update.disabled = true;
  fields.feedback.textContent = "Aggiornamento in corso...";
  fields.feedback.classList.remove("is-warning");

  try {
    const response = await fetch(RATES_API_URL, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`Risposta HTTP ${response.status}`);
    }

    const data = await response.json();
    const eurUsd = Number(data?.rates?.USD);
    const eurMga = Number(data?.rates?.MGA);

    if (data?.result !== "success" || !Number.isFinite(eurUsd) || !Number.isFinite(eurMga)) {
      throw new Error("Risposta cambio non valida");
    }

    const updatedAt = data.time_last_update_utc
      ? new Date(data.time_last_update_utc).toISOString()
      : new Date().toISOString();

    rates = {
      eurUsd: String(eurUsd),
      eurMga: String(eurMga),
      updatedAt
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(rates));
    fields.feedback.textContent = "Tassi aggiornati online e salvati sul telefono.";
    render();
  } catch {
    fields.feedback.textContent = "Aggiornamento non riuscito. Controlla la connessione o inserisci i tassi a mano.";
    fields.feedback.classList.add("is-warning");
  } finally {
    fields.update.disabled = false;
  }
}

function convert(amount, from, to) {
  const eurUsd = parseNumber(rates.eurUsd);
  const eurMga = parseNumber(rates.eurMga);

  if (!Number.isFinite(eurUsd) || !Number.isFinite(eurMga)) {
    return Number.NaN;
  }

  const valueInEur = from === "EUR"
    ? amount
    : from === "USD"
      ? amount / eurUsd
      : amount / eurMga;

  if (to === "EUR") {
    return valueInEur;
  }

  return to === "USD" ? valueInEur * eurUsd : valueInEur * eurMga;
}

function renderStatus() {
  const hasRates = parseNumber(rates.eurUsd) > 0 && parseNumber(rates.eurMga) > 0;

  if (!hasRates) {
    fields.status.textContent = "Inserisci i tassi prima dell'uso offline";
    fields.status.classList.add("is-warning");
    return;
  }

  const date = rates.updatedAt ? new Date(rates.updatedAt) : null;
  const formattedDate = date
    ? new Intl.DateTimeFormat("it-IT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }).format(date)
    : "data non disponibile";

  fields.status.textContent = `Aggiornati: ${formattedDate}`;
  fields.status.classList.remove("is-warning");
}

function render() {
  fields.eurUsd.value = rates.eurUsd;
  fields.eurMga.value = rates.eurMga;
  renderStatus();

  const amount = parseNumber(fields.amount.value);

  if (!Number.isFinite(amount)) {
    fields.result.textContent = "--";
    return;
  }

  const converted = convert(amount, fields.from.value, fields.to.value);

  if (!Number.isFinite(converted)) {
    fields.result.textContent = "Imposta i tassi";
    return;
  }

  fields.result.textContent = `${formatNumber(converted, fields.to.value)} ${currencies[fields.to.value].label}`;
}

function swapCurrencies() {
  const previousFrom = fields.from.value;
  fields.from.value = fields.to.value;
  fields.to.value = previousFrom;
  render();
}

fields.amount.addEventListener("input", render);
fields.from.addEventListener("change", render);
fields.to.addEventListener("change", render);
fields.save.addEventListener("click", saveRates);
fields.update.addEventListener("click", updateRatesOnline);
fields.swap.addEventListener("click", swapCurrencies);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js");
  });
}

render();
