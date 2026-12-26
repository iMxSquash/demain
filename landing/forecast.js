// Computation of the landing page, without DOM or clock. Amounts are integer cents, dates are
// ISO days, and "today" is always an argument, as in src/domain.

const DAY_MS = 86_400_000;
const AMOUNT = /^(-?)(\d{1,7})(?:[.,](\d{1,2}))?$/;
/** Basis points over a year to a monthly rate: 10000 basis points x 12 months. */
const MONTHLY_RATE_DENOMINATOR = 120_000;

/** Months drawn by the comparison, the longest preset of the app. */
export const HORIZON_MONTHS = 24;

/** Cents, or null when the text is not an amount. Never goes through a floating-point number. */
export function parseAmount(text) {
  const match = AMOUNT.exec(text.replace(/\s/g, "").replace("\u2212", "-"));
  if (!match) return null;
  const [, sign, units, decimals = ""] = match;
  const cents = Number(units + decimals.padEnd(2, "0"));
  return sign && cents ? -cents : cents;
}

const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const toIsoDay = (time) => new Date(time).toISOString().slice(0, 10);

/** Last day of the month `offset` months after the one of `today`. */
export function monthEnd(today, offset) {
  const [year, month] = today.split("-").map(Number);
  return toIsoDay(Date.UTC(year, month + offset, 0));
}

/** First day of the month `offset` months after the one of `today`. */
export function monthStart(today, offset) {
  const [year, month] = today.split("-").map(Number);
  return toIsoDay(Date.UTC(year, month - 1 + offset, 1));
}

/** Day 31 falls on the last day of shorter months, as recurrences do in the app. */
function isDue(item, date) {
  const [year, month, day] = date.split("-").map(Number);
  return day === Math.min(item.day, daysInMonth(year, month));
}

/**
 * Balance of each day from `today` to `end`. What is due today is already in the balance: only
 * the following days move it.
 */
export function dailyForecast({ today, end, balance, items }) {
  const days = [];
  let current = balance;
  for (let time = Date.parse(today); time <= Date.parse(end); time += DAY_MS) {
    const date = toIsoDay(time);
    const due = date === today ? [] : items.filter((item) => isDue(item, date));
    current = due.reduce((total, item) => total + item.amount, current);
    days.push({ date, balance: current, due });
  }
  const low = days.reduce((lowest, day) => (day.balance < lowest.balance ? day : lowest));
  return { days, low, final: current };
}

/** The same schedule as src/domain/loan.ts, which tests/landing checks. */
export function loanSchedule(principal, months, annualRateBp) {
  const rate = annualRateBp / 10_000 / 12;
  const payment =
    annualRateBp === 0
      ? Math.floor(principal / months)
      : Math.round((principal * rate) / (1 - (1 + rate) ** -months));
  let remaining = principal;
  return Array.from({ length: months }, (_, index) => {
    const interest = Math.round((remaining * annualRateBp) / MONTHLY_RATE_DENOMINATOR);
    const payoff = remaining + interest;
    const amount = index === months - 1 ? payoff : Math.min(payment, payoff);
    remaining = payoff - amount;
    return { amount, remaining };
  });
}

// A flow gives the cents that move in a month, month 1 being the next one.
const once = (at, amount) => (month) => (month === at ? amount : 0);
const everyMonthFrom = (start, amount) => (month) => (month >= start ? amount : 0);
const sum =
  (...flows) =>
  (month) =>
    flows.reduce((total, flow) => total + flow(month), 0);

function borrowed(signedAt, principal, months, rateBp) {
  const schedule = loanSchedule(principal, months, rateBp);
  return {
    flow: (month) => -(schedule[month - signedAt - 1]?.amount ?? 0),
    owedAtEnd:
      signedAt === HORIZON_MONTHS
        ? principal
        : (schedule[HORIZON_MONTHS - signedAt - 1]?.remaining ?? 0),
    total: schedule.reduce((total, { amount }) => total + amount, 0),
  };
}

/** Three ways to take each decision, the first one being the reference. */
export const decisions = {
  car({ price, running, carRate, carMonths }) {
    const credit = borrowed(1, price, carMonths, carRate);
    return [
      {
        name: "Comptant",
        flow: sum(once(1, -price), everyMonthFrom(1, -running)),
        cost: price,
      },
      {
        name: "À crédit",
        flow: sum(credit.flow, everyMonthFrom(1, -running)),
        cost: credit.total,
        owedAtEnd: credit.owedAtEnd,
      },
      {
        name: "Dans un an",
        flow: sum(once(13, -price), everyMonthFrom(13, -running)),
        cost: price,
      },
    ];
  },
  move({ rent, newRent, movingFees }) {
    const leaveAt = (month, name) => {
      const flow = sum(once(month, -movingFees), everyMonthFrom(month, rent - newRent));
      const paidMonths = HORIZON_MONTHS - month + 1;
      return { name, flow, cost: movingFees + paidMonths * (newRent - rent) };
    };
    return [
      { name: "Rester", flow: () => 0, cost: 0 },
      leaveAt(3, "Dans 3 mois"),
      leaveAt(12, "Dans un an"),
    ];
  },
  trip({ tripPrice, tripRate, tripMonths }) {
    const credit = borrowed(3, tripPrice, tripMonths, tripRate);
    return [
      { name: "Dans 3 mois", flow: once(3, -tripPrice), cost: tripPrice },
      { name: "Dans 9 mois", flow: once(9, -tripPrice), cost: tripPrice },
      {
        name: "En plusieurs fois",
        flow: credit.flow,
        cost: credit.total,
        owedAtEnd: credit.owedAtEnd,
      },
    ];
  },
};

/** Balance at the end of each month, month 0 being today. */
export function project({ start, monthly, option }) {
  const balances = [start];
  for (let month = 1; month <= HORIZON_MONTHS; month += 1) {
    balances.push(balances[month - 1] + monthly + option.flow(month));
  }
  const lowMonth = balances.indexOf(Math.min(...balances));
  return { ...option, balances, lowMonth };
}
