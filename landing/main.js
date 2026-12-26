// Landing page: reads the visitor's figures, computes with forecast.js and draws. Nothing is
// stored or sent, and the content security policy of index.html forbids any request.

import {
  dailyForecast,
  decisions,
  HORIZON_MONTHS,
  monthEnd,
  monthStart,
  parseAmount,
  project,
} from "./forecast.js";
import { clear, glide, motion } from "./motion.js";

const COMPACT = matchMedia("(max-width: 760px)");
const MAX_RATE_BP = 3_000;
const MAX_MONTHS = 120;
const LINE_DASHES = ["", "6 5", "0 5"];
const MARK_RADIUS = 4.5;
const GRID_STEPS = 4;
/** Closer to the end of the month than this, the page opens on the next one. */
const MIN_DAYS_LEFT = 8;

const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  .map((part) => String(part).padStart(2, "0"))
  .join("-");

// ---- Text ----

const dateFormat = (options) => {
  const format = new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
  return (date) => format.format(new Date(date)).replace(/^1(?= )/, "1er");
};
const longDay = dateFormat({ day: "numeric", month: "long" });
const dayText = (date) => longDay(date).replace(" ", "\u00a0");
const shortDayText = dateFormat({ day: "numeric", month: "short" });
const monthName = dateFormat({ month: "long" });
const monthYear = dateFormat({ month: "long", year: "numeric" });
const shortMonth = dateFormat({ month: "short", year: "numeric" });

const numberFormats = [0, 2].map(
  (digits) =>
    new Intl.NumberFormat("fr-FR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
);
/** "1 240" or "1 240,50", with the minus sign of the app. */
const plainAmount = (cents) =>
  numberFormats[cents % 100 === 0 ? 0 : 1].format(cents / 100).replace("-", "\u2212");
const amountText = (cents) => `${plainAmount(cents)}\u00a0€`;
/** Whole euros: a projection over 24 months has no meaningful cents. */
const roundText = (cents) => amountText(Math.round(cents / 100) * 100);
const signedText = (cents) => (cents > 0 ? `+${amountText(cents)}` : amountText(cents));

// ---- DOM ----

const byId = (id) => document.getElementById(id);

function html(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const twoTone = (dim, text) => [html("span", { class: "dim" }, dim), ` ${text}`];

// ---- Fields ----

const wholeNumber = (min, max) => (text) => {
  const value = /^\d{1,3}$/.test(text.trim()) ? Number(text) : NaN;
  return value >= min && value <= max ? value : null;
};

const KINDS = {
  amount: {
    parse: (text) => {
      const cents = parseAmount(text);
      return cents === null || cents < 0 ? null : cents;
    },
    format: plainAmount,
    expected: "un montant, comme 1\u00a0240 ou 1\u00a0240,50",
    refused: /[^\d\s.,]/,
  },
  balance: {
    parse: parseAmount,
    format: plainAmount,
    expected: "un montant, comme 1\u00a0240 ou -80",
    refused: /[^\d\s.,\u2212-]/,
  },
  day: { parse: wholeNumber(1, 31), format: String, expected: "un jour, de 1 à 31", refused: /\D/ },
  months: {
    parse: wholeNumber(1, MAX_MONTHS),
    format: String,
    expected: `un nombre de mois, de 1 à ${MAX_MONTHS}`,
    refused: /\D/,
  },
  rate: {
    parse: (text) => {
      const basisPoints = parseAmount(text);
      return basisPoints === null || basisPoints < 0 || basisPoints > MAX_RATE_BP
        ? null
        : basisPoints;
    },
    format: plainAmount,
    expected: `un taux, de 0 à ${MAX_RATE_BP / 100}\u00a0%`,
    refused: /[^\d.,]/,
  },
};

const figures = {};

function bindField(input) {
  const name = input.dataset.field;
  const kind = KINDS[input.dataset.kind ?? (name === "balance" ? "balance" : "amount")];
  const hint = input.closest(".figures").querySelector(".hint");
  const restingHint = hint.textContent;
  let committed = kind.parse(input.value);
  figures[name] = committed;

  input.addEventListener("beforeinput", (event) => {
    if (event.data && kind.refused.test(event.data)) event.preventDefault();
  });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("input", () => {
    const value = kind.parse(input.value);
    input.setAttribute("aria-invalid", value === null);
    if (value === null) return;
    figures[name] = value;
    render(motion("zoom", "slide"));
  });
  input.addEventListener("change", () => {
    const value = kind.parse(input.value);
    const isValid = value !== null;
    // "45" passes through "4", a valid day: a refused text goes back to the value before it.
    if (isValid) committed = value;
    figures[name] = committed;
    input.value = kind.format(committed);
    input.removeAttribute("aria-invalid");
    render();
    hint.toggleAttribute("data-error", !isValid);
    hint.textContent = isValid
      ? restingHint
      : `Il faut ${kind.expected}. ${input.value} est gardé.`;
    announce();
  });
}

// ---- Charts ----

/** Rounded steps (1, 2, 2.5 or 5 times a power of ten) that cover the range. */
function gridValues(min, max) {
  const rough = (max - min) / GRID_STEPS || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= rough) * power;
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

const scale = (fromMin, fromMax, toMin, toMax) => (value) =>
  toMin + ((value - fromMin) / (fromMax - fromMin || 1)) * (toMax - toMin);

/** Disc, ring and half-filled disc, the markers of the app for series 1 to 3. */
function marker(index, x, y) {
  const group = svg("g", { class: `series-${index + 1}`, transform: `translate(${x} ${y})` });
  group.append(svg("circle", { class: "mark", r: MARK_RADIUS }));
  if (index === 0) group.append(svg("circle", { class: "mark-fill", r: MARK_RADIUS }));
  if (index === 2) {
    group.append(
      svg("path", {
        class: "mark-fill",
        d: `M0-${MARK_RADIUS}a${MARK_RADIUS} ${MARK_RADIUS} 0 0 1 0 ${2 * MARK_RADIUS}z`,
      }),
    );
  }
  return group;
}

/**
 * Binds the range laid over a chart. `draw` returns the plot of the current size:
 * `{ node, left, right, count, read(index) }`, where read gives the tooltip lines, the text for
 * assistive technology, the abscissa and the marks of one position.
 */
function readableChart(container, draw) {
  const reader = container.querySelector(".chart-reader");
  const tooltip = container.querySelector(".chart-tooltip");
  let plot;
  let isReading = false;

  const show = (index) => {
    const { lines, x, marks, label } = plot.read(index);
    reader.value = index;
    reader.setAttribute("aria-valuetext", label);
    plot.node.querySelector(".reading")?.remove();
    tooltip.hidden = !isReading;
    if (!isReading) return;
    const rule = svg("line", { class: "rule", x1: x, x2: x, y1: plot.top, y2: plot.bottom });
    plot.node.append(svg("g", { class: "reading" }, rule, ...marks));
    tooltip.replaceChildren(
      ...lines.map((cells) => html("span", {}, ...cells.map((cell) => html("span", {}, cell)))),
    );
    const width = tooltip.offsetWidth;
    const isAfter = x + 16 + width <= container.clientWidth;
    const left = isAfter ? x + 16 : Math.max(0, x - 16 - width);
    tooltip.style.transform = `translate(${left}px, ${plot.top}px)`;
  };

  /** Without a timing (first drawing, new width), the plot is in place at once. */
  const redraw = (timing) => {
    const past = plot;
    past?.node.remove();
    plot = draw(container.clientWidth);
    container.prepend(plot.node);
    if (past && timing) {
      if (past.count === plot.count) glide(past.node, plot.node, timing);
      else plot.node.animate({ opacity: [0, 1] }, motion("fade", "enter"));
    }
    reader.max = plot.count - 1;
    show(Math.min(Number(reader.value), plot.count - 1));
  };

  const readAt = (event) => {
    const x = event.clientX - container.getBoundingClientRect().left;
    const ratio = (x - plot.left) / (plot.right - plot.left);
    isReading = true;
    show(Math.round(Math.min(1, Math.max(0, ratio)) * (plot.count - 1)));
  };
  const stop = () => {
    isReading = false;
    show(Number(reader.value));
  };

  reader.addEventListener("pointermove", readAt);
  reader.addEventListener("pointerdown", readAt);
  reader.addEventListener("pointerleave", stop);
  reader.addEventListener("blur", stop);
  reader.addEventListener("keydown", () => (isReading = true));
  reader.addEventListener("focus", () => {
    if (!reader.matches(":focus-visible")) return;
    isReading = true;
    show(Number(reader.value));
  });
  // The pointer already set the value from the plot; the native one is a few pixels off.
  reader.addEventListener("input", () => {
    if (reader.matches(":active")) return;
    show(Number(reader.value));
  });
  new ResizeObserver(() => redraw()).observe(container);
  return redraw;
}

// ---- The month ----

let month;

function computeMonth() {
  const offset = Number(document.querySelector("[name=horizon]:checked").value);
  month = dailyForecast({
    today,
    end: monthEnd(today, offset),
    balance: figures.balance,
    items: [
      { name: "Salaire", amount: figures.salary, day: figures.salaryDay },
      { name: "Loyer", amount: -figures.rent, day: figures.rentDay },
      { name: "Factures", amount: -figures.bills, day: figures.billsDay },
    ],
  });
}

const movements = () =>
  month.days.flatMap(({ date, balance, due }, index) =>
    due.map((item) => ({ ...item, date, balance, index })),
  );

function lowTexts() {
  const { low } = month;
  if (low.date === today) return ["Au plus bas,", "c’est aujourd’hui."];
  const lead = low.balance < 0 ? "Vous passeriez sous zéro," : "Au plus bas,";
  return [lead, `${amountText(low.balance)} le ${dayText(low.date)}.`];
}

const answerLead = () => (month.final < 0 ? "Il vous manquerait" : "Il vous resterait");

function renderMonth() {
  computeMonth();
  const figure = byId("reste");
  const amount = plainAmount(Math.abs(month.final));
  byId("reste-libelle").textContent = answerLead();
  figure.replaceChildren(amount, html("span", { class: "dim" }, "\u00a0€"));
  figure.toggleAttribute("data-long", amount.length > 7);
  byId("plus-bas").replaceChildren(...twoTone(...lowTexts()));
  byId("mouvements").replaceChildren(
    ...movements().map(({ date, name, amount: moved, balance }) =>
      html(
        "tr",
        {},
        html("th", { scope: "row" }, shortDayText(date)),
        html("td", {}, name),
        html("td", {}, signedText(moved)),
        html("td", {}, amountText(balance)),
      ),
    ),
  );
}

/** Puts each label on the first row where it fits, on the left of its day near the right edge. */
function placeLabels(items, x, width) {
  const rows = [];
  return items.map((item) => {
    const texts = [shortDayText(item.date), `${item.name} ${signedText(item.amount)}`];
    // 7.6 px a character is the widest average of Outfit at 14 px.
    const size = Math.max(...texts.map((text) => text.length)) * 7.6 + 12;
    const at = x(item.index);
    const isBefore = at + size > width;
    const [from, to] = isBefore ? [at - size, at] : [at, at + size];
    let row = rows.findIndex((taken) => taken.every(([start, end]) => to <= start || from >= end));
    if (row === -1) row = rows.push([]) - 1;
    rows[row].push([from, to]);
    return { texts, at, row, isBefore, index: item.index };
  });
}

const drawMonth = readableChart(byId("courbe-mois"), (width) => {
  if (!month) renderMonth();
  const { days, low } = month;
  const isCompact = COMPACT.matches;
  const top = 44;
  const bottom = isCompact ? 184 : 232;
  const right = width - 8;
  const x = scale(0, days.length - 1, 8, right);
  const balances = days.map(({ balance }) => balance);
  const y = scale(Math.min(0, ...balances), Math.max(0, ...balances), bottom, top + 8);

  const labels = isCompact ? [] : placeLabels(movements(), x, width);
  const rowCount = Math.max(1, ...labels.map(({ row }) => row + 1));
  const height = isCompact ? 200 : bottom + 16 + rowCount * 52;
  const path = days
    .map(({ balance }, index) =>
      index === 0 ? `M${x(0)} ${y(balance)}` : `H${x(index)}V${y(balance)}`,
    )
    .join("");

  const node = svg("svg", { height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });
  node.append(
    svg("path", { class: "zero", d: `M0 ${y(0)}H${width}`, "data-glide": "zero" }),
    svg(
      "text",
      {
        class: "muted",
        transform: `translate(${width} ${y(0) - 8})`,
        "text-anchor": "end",
        "data-glide": "zero-label",
      },
      "0\u00a0€",
    ),
    ...labels.map(({ at, row, index }) =>
      svg("path", {
        class: "grid",
        d: `M${at} ${y(balances[index])}V${bottom + 56 + row * 52}`,
        "data-glide": `movement-${index}`,
      }),
    ),
    svg("line", { class: "rule", x1: x(0), x2: x(0), y1: 30, y2: bottom }),
    svg("rect", { class: "pill", x: 0.5, y: 0.5, width: 98, height: 30, rx: 15 }),
    svg("text", { class: "muted", x: 49.5, y: 20, "text-anchor": "middle" }, "Aujourd’hui"),
    svg("path", {
      class: "line month-line",
      d: path,
      "stroke-dasharray": "6 5",
      "data-glide": "line",
    }),
    svg("circle", {
      class: "mark-fill month-line",
      transform: `translate(${x(0)} ${y(balances[0])})`,
      r: MARK_RADIUS,
      "data-glide": "today",
    }),
    ...labels.map(({ texts, at, row, isBefore }) => {
      const attributes = {
        x: at + (isBefore ? -10 : 10),
        "text-anchor": isBefore ? "end" : "start",
      };
      const line = bottom + 32 + row * 52;
      return svg(
        "g",
        {},
        svg("text", { ...attributes, class: "muted", y: line }, texts[0]),
        svg("text", { ...attributes, y: line + 20 }, texts[1]),
      );
    }),
  );
  if (low.date !== today) {
    const at = days.indexOf(low);
    node.append(
      svg("circle", {
        class: "mark month-line",
        transform: `translate(${x(at)} ${y(low.balance)})`,
        r: MARK_RADIUS,
        "data-glide": `low-${low.date}`,
      }),
    );
  }

  return {
    node,
    top: 36,
    bottom,
    left: x(0),
    right,
    count: days.length,
    read: (index) => {
      const { date, balance, due } = days[index];
      return {
        x: x(index),
        label: `${dayText(date)}, ${amountText(balance)}`,
        lines: [
          [dayText(date)],
          ["Solde", amountText(balance)],
          ...due.map(({ name, amount }) => [name, signedText(amount)]),
        ],
        marks: [
          svg("circle", { class: "mark-fill month-line", cx: x(index), cy: y(balance), r: 5.5 }),
        ],
      };
    },
  };
});

// ---- The comparison ----

let options;

const chosenDecision = () => document.querySelector("[name=decision]:checked").value;
const monthAt = (index) => monthStart(today, index);
const lowBalance = ({ balances, lowMonth }) => balances[lowMonth];

const lowWhen = ({ lowMonth }) =>
  lowMonth === 0 ? "aujourd’hui" : `en ${monthYear(monthAt(lowMonth))}`;

/** What the second option does to the lowest balance of the first one. */
function lowChange(lead, first, second) {
  if (lowBalance(first) === lowBalance(second)) {
    return `${lead}, votre point bas ne change pas.`;
  }
  return `${lead}, votre point bas passe de ${roundText(lowBalance(first))} à ${roundText(lowBalance(second))}.`;
}

const extraCost = (lead, cents) =>
  cents === 0 ? `${lead} ne coûte rien de plus.` : `${lead} coûte ${roundText(cents)} de plus.`;

const moveCost = ({ cost }) =>
  cost < 0 ? `vous fait gagner ${roundText(-cost)}` : `vous coûte ${roundText(cost)}`;

const TAKEAWAYS = {
  car: ([cash, credit]) => [
    lowChange("À crédit", cash, credit),
    extraCost("La voiture", credit.cost - cash.cost),
  ],
  move: ([, soon, later]) => [
    `Partir dans 3 mois ${moveCost(soon)} sur 24 mois.`,
    `Partir dans un an ${moveCost(later)}.`,
  ],
  trip: ([soon, later, instalments]) => [
    lowChange("En partant dans 9 mois", soon, later),
    extraCost("Payer en plusieurs fois", instalments.cost - soon.cost),
  ],
};

const COST_LABELS = {
  car: "Prix payé",
  move: "Coût sur 24\u00a0mois",
  trip: "Prix payé",
};

function computeOptions() {
  const monthly = figures.salary - figures.rent - figures.bills - figures.everyday;
  const start = figures.balance + figures.savings;
  options = decisions[chosenDecision()](figures).map((option) =>
    project({ start, monthly, option }),
  );
}

function optionRow(option, index) {
  const sample = svg(
    "svg",
    { class: `line-sample series-${index + 1}`, viewBox: "0 0 44 12", "aria-hidden": "true" },
    svg("line", {
      class: "line",
      x1: 1,
      x2: 43,
      y1: 6,
      y2: 6,
      "stroke-dasharray": LINE_DASHES[index],
    }),
    marker(index, 22, 6),
  );
  const costLabel = COST_LABELS[chosenDecision()];
  const cell = (label, cents, detail) => {
    const value = html("span", cents < 0 ? { class: "negative" } : {}, roundText(cents));
    if (detail) value.append(html("small", {}, detail));
    return html("td", { role: "cell", "data-label": label }, value);
  };
  return html(
    "tr",
    { role: "row" },
    html("th", { scope: "row", role: "rowheader" }, sample, option.name),
    cell("Point bas", lowBalance(option), lowWhen(option)),
    cell(costLabel, option.cost),
    cell(
      "Dans 24\u00a0mois",
      option.balances.at(-1),
      option.owedAtEnd ? `et ${roundText(option.owedAtEnd)} à rembourser` : "",
    ),
  );
}

function renderComparison() {
  computeOptions();
  const decision = chosenDecision();
  for (const sentence of document.querySelectorAll("[data-decision]")) {
    sentence.hidden = sentence.dataset.decision !== decision;
  }
  byId("conclusion").replaceChildren(...twoTone(...TAKEAWAYS[decision](options)));
  byId("colonne-cout").textContent = COST_LABELS[decision];
  byId("options").replaceChildren(...options.map(optionRow));
  byId("rappel").textContent =
    `${amountText(figures.balance)} sur le compte, ${amountText(figures.salary)} de salaire, ` +
    `${amountText(figures.rent)} de loyer et ${amountText(figures.bills)} de factures`;
}

/** Names at the end of the lines, pushed apart when two lines end close to each other. */
function endLabels(ends) {
  const sorted = [...ends].sort((a, b) => a.y - b.y);
  sorted.forEach((end, index) => {
    if (index > 0) end.y = Math.max(end.y, sorted[index - 1].y + 20);
  });
  return sorted;
}

const drawComparison = readableChart(byId("courbe-comparaison"), (width) => {
  if (!options) renderComparison();
  const isCompact = COMPACT.matches;
  const height = isCompact ? 280 : 340;
  const [top, bottom] = [16, height - 32];
  const all = options.flatMap(({ balances }) => balances);
  const values = gridValues(Math.min(0, ...all), Math.max(...all));
  const left = isCompact ? 66 : 72;
  const right = width - (isCompact ? 8 : 132);
  const x = scale(0, HORIZON_MONTHS, left, right);
  const y = scale(values[0], values.at(-1), bottom, top);
  const tickStep = isCompact ? 12 : 6;
  const ticks = Array.from(
    { length: HORIZON_MONTHS / tickStep + 1 },
    (_, index) => index * tickStep,
  );

  const node = svg("svg", { height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });
  for (const value of values) {
    node.append(
      svg("path", {
        d: `M${left} ${y(value)}H${right}`,
        class: value === 0 ? "zero" : "grid",
      }),
      svg(
        "text",
        { class: "muted", x: left - 12, y: y(value) + 4, "text-anchor": "end" },
        roundText(value),
      ),
    );
  }
  for (const tick of ticks) {
    const anchor = tick === 0 ? "start" : tick === HORIZON_MONTHS && isCompact ? "end" : "middle";
    const text = tick === 0 ? "Aujourd’hui" : shortMonth(monthAt(tick));
    node.append(
      svg("text", { class: "muted", x: x(tick), y: height - 6, "text-anchor": anchor }, text),
    );
  }
  options.forEach(({ balances }, index) => {
    const d = balances.map((value, at) => `${at ? "L" : "M"}${x(at)} ${y(value)}`).join("");
    node.append(
      svg("path", {
        class: `line series-${index + 1}`,
        d,
        "stroke-dasharray": LINE_DASHES[index],
        "data-glide": `line-${index}`,
      }),
    );
  });
  options.forEach((option, index) => {
    const low = marker(index, x(option.lowMonth), y(lowBalance(option)));
    low.dataset.glide = `low-${index}-${option.lowMonth}`;
    node.append(low);
  });
  if (!isCompact) {
    const ends = options.map(({ name, balances }, index) => ({
      name,
      index,
      y: y(balances.at(-1)),
    }));
    for (const end of endLabels(ends)) {
      const transform = `translate(${right + 12} ${end.y + 5})`;
      node.append(svg("text", { transform, "data-glide": `name-${end.index}` }, end.name));
    }
  }

  return {
    node,
    top,
    bottom,
    left,
    right,
    count: HORIZON_MONTHS + 1,
    read: (index) => {
      const when = index === 0 ? "Aujourd’hui" : `Fin ${monthYear(monthAt(index))}`;
      const lines = options.map(({ name, balances }) => [name, roundText(balances[index])]);
      return {
        x: x(index),
        label: `${when}\u00a0: ${lines.map((line) => line.join(" ")).join(", ")}`,
        lines: [[when], ...lines],
        marks: options.map(({ balances }, at) => marker(at, x(index), y(balances[index]))),
      };
    },
  };
});

// ---- Page ----

function render(timing) {
  renderMonth();
  drawMonth(timing);
  renderComparison();
  drawComparison(timing);
}

/** Said once the visitor leaves a field, not at each key. */
function announce() {
  byId("annonce-mois").textContent =
    `${answerLead()} ${amountText(Math.abs(month.final))} fin ${monthName(month.days.at(-1).date)}. ` +
    lowTexts().join(" ");
  byId("annonce-comparaison").textContent = byId("conclusion").textContent;
}

function bindCopy() {
  const button = byId("copier");
  const restingText = button.textContent;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(byId("commande").textContent);
      button.textContent = "Commande copiée";
      byId("commande").animate({ backgroundPosition: ["100% 0", "0% 0"] }, motion("draw", "move"));
    } catch {
      // No clipboard permission: the command is selected for the visitor to copy.
      getSelection().selectAllChildren(byId("commande"));
      button.textContent = "Commande sélectionnée";
    }
    byId("annonce-copie").textContent = button.textContent;
    setTimeout(() => (button.textContent = restingText), 2_000);
  });
}

/** The link of the section in the middle of the window, under one mark that slides to it. */
function bindCapsule() {
  const capsule = document.querySelector(".capsule");
  const links = [...capsule.querySelectorAll("a")];
  const mark = html("span", { class: "capsule-mark" });
  const crossed = new Set();

  const place = () => {
    const current = [...crossed].at(-1);
    for (const link of links) {
      if (link === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    mark.toggleAttribute("data-on", Boolean(current));
    if (!current) return;
    const { offsetLeft: left, offsetTop: top, offsetWidth: width } = current;
    const right = capsule.clientWidth - left - width;
    mark.style.clipPath = `inset(${top}px ${right}px ${top}px ${left}px round 10px)`;
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const link = links.find(({ hash }) => hash === `#${target.id}`);
        if (isIntersecting) crossed.add(link);
        else crossed.delete(link);
      }
      place();
    },
    // Taller than the gap between two sections: the mark goes straight from one to the next.
    { rootMargin: "-38% 0px -38% 0px" },
  );
  for (const { hash } of links) observer.observe(document.querySelector(hash));
  capsule.prepend(mark);
  new ResizeObserver(place).observe(capsule);
}

/**
 * Plays the arrival of each `[data-arrive]` once, when it comes into view (styles.css, Motion).
 * What the visitor already sees when the page opens stays as it is, apart from the figures and
 * the charts: this script draws them, so index.html marks them as waiting.
 */
function bindArrivals() {
  const arrive = async (node) => {
    // A slow image would arrive empty; a broken one arrives with its text.
    await node
      .querySelector("img")
      ?.decode()
      .catch(() => {});
    node.classList.replace("waiting", "arrived");
  };
  const observe = (selector, rootMargin) => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) {
            target.classList.add("waiting");
            continue;
          }
          observer.unobserve(target);
          arrive(target);
        }
      },
      { rootMargin },
    );
    for (const node of document.querySelectorAll(selector)) observer.observe(node);
  };
  observe(".hero [data-arrive]", "0px 0px -10% 0px");
  observe("section:not(.hero) [data-arrive]", "0px 0px -18% 0px");

  // The line has reached the end of the month: one ring ties the lowest point to its sentence.
  byId("courbe-mois").addEventListener("animationend", ({ currentTarget }) => {
    const low =
      currentTarget.querySelector("[data-glide^=low]") ??
      currentTarget.querySelector("[data-glide=today]");
    const place = low.getAttribute("transform");
    const ring = svg("g", { transform: place }, svg("circle", { class: "ring", r: MARK_RADIUS }));
    low.before(ring);
    ring.firstChild
      .animate({ transform: ["scale(1)", "scale(5)"], opacity: [1, 0] }, motion("draw", "enter"))
      .finished.then(() => ring.remove());
  });
}

/** The sentence at the height of the eyes keeps the full tone; the last one read stays lit. */
function bindSituations() {
  const rows = [...document.querySelectorAll(".situations > div")];
  const observer = new IntersectionObserver(
    (entries) => {
      const read = entries.find(({ isIntersecting }) => isIntersecting)?.target;
      if (!read) return;
      for (const row of rows) row.toggleAttribute("data-read", row === read);
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  for (const row of rows) observer.observe(row);
}

/** What a choice replaces, besides the curves. */
const ANSWERS = { horizon: ["reste", "plus-bas"], decision: ["conclusion", "options"] };

for (const segment of document.querySelectorAll("[data-horizon]")) {
  segment.textContent = `Fin ${monthName(monthEnd(today, Number(segment.dataset.horizon)))}`;
}
const daysLeft = Number(monthEnd(today, 0).slice(-2)) - now.getDate();
document.querySelector(`[name=horizon][value="${daysLeft < MIN_DAYS_LEFT ? 1 : 0}"]`).checked =
  true;
document.querySelectorAll("[data-field]").forEach(bindField);
for (const input of document.querySelectorAll("[name=horizon], [name=decision]")) {
  input.addEventListener("change", () => {
    render(motion("draw", "zoom"));
    for (const id of ANSWERS[input.name]) clear(byId(id));
    announce();
  });
}
bindCopy();
bindCapsule();
bindSituations();
render();
bindArrivals();
