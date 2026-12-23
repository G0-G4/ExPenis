"use strict";

const reportYear = 2026;
const firstDay = `${reportYear}-01-01`;
const lastDay = `${reportYear}-12-31`;
const monthNames = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];

const byId = (id) => document.getElementById(id);
const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const signedNumber = new Intl.NumberFormat("ru-RU", {
  signDisplay: "exceptZero",
  maximumFractionDigits: 2,
});
const plural = new Intl.PluralRules("ru-RU");
const fullDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const money = (value) => `${number.format(value)}\u00a0₽`;
const withCount = (count, forms) => `${number.format(count)} ${forms[plural.select(count)]}`;
const operationsLabel = (count) => withCount(count, {
  one: "операция", few: "операции", many: "операций",
});

function normalizeTransaction(transaction) {
  // Naive dates use the calendar day recorded in ExPenis. Zoned dates use UTC.
  const recordedAt = transaction.created_at;
  const day = /(?:Z|[+-]\d{2}:\d{2})$/i.test(recordedAt)
    ? new Date(recordedAt).toISOString().slice(0, 10)
    : recordedAt.slice(0, 10);
  return {
    date: Date.parse(day),
    type: transaction.type,
    amount: transaction.amount_rubles,
    category: transaction.category,
    description: transaction.description,
    account: transaction.account,
    currency: transaction.currency_code,
    nativeAmount: transaction.amount,
  };
}

function summarize(transactions) {
  const months = monthNames.map((name) => ({
    name, income: 0, expense: 0, operations: 0, categories: new Map(),
  }));
  const year = { income: 0, expense: 0, operations: transactions.length };
  const days = new Map();
  const expenseGroups = new Map();
  let largestExpense = null;

  for (const transaction of transactions) {
    const { date, type, amount, category } = transaction;
    const month = months[new Date(date).getUTCMonth()];
    const day = days.get(date) ?? { date, income: 0, expense: 0, sources: new Set() };
    month[type] += amount;
    month.operations++;
    day[type] += amount;
    year[type] += amount;
    days.set(date, day);

    if (type === "income") {
      day.sources.add(category);
    } else {
      month.categories.set(category, (month.categories.get(category) ?? 0) + amount);
      const group = expenseGroups.get(category) ?? { category, count: 0, total: 0 };
      group.count++;
      group.total += amount;
      expenseGroups.set(category, group);
      if (!largestExpense || amount > largestExpense.amount) largestExpense = transaction;
    }
  }

  const net = (day) => day.income - day.expense;
  const bestDay = [...days.values()].reduce((best, day) => (
    !best || net(day) > net(best) || (net(day) === net(best) && day.date < best.date) ? day : best
  ), null);
  const groups = [...expenseGroups.values()].sort((left, right) => (
    right.count - left.count || right.total - left.total
  ));
  const cafe = groups.find(({ category }) => /кафе|кофейн|cafe|coffee|café/i.test(category));
  return { months, year, largestExpense, bestDay, spotlight: cafe ?? groups[0] };
}

function renderChart(months) {
  const peak = Math.max(...months.map(({ income, expense }) => Math.max(income, expense)));
  const rublesPerCentimeter = peak < 20000 ? 1000 : Math.ceil(peak / 200000) * 10000;
  const tickSize = 5 * rublesPerCentimeter;
  const maxAmount = tickSize * Math.max(1, Math.ceil(peak / tickSize));
  byId("chart-scale").textContent = `1 см = ${money(rublesPerCentimeter)}`;
  const grid = byId("chart-grid");
  for (let amount = maxAmount; amount >= 0; amount -= tickSize) {
    const line = document.createElement("div");
    const label = document.createElement("span");
    line.className = "chart-line";
    label.textContent = `${amount / rublesPerCentimeter} см`;
    line.append(label);
    grid.append(line);
  }

  const chart = byId("chart-months");
  const monthButtons = months.map((month, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "month-button";
    button.setAttribute("aria-label", `${month.name}. Доходы ${money(month.income)}, расходы ${money(month.expense)}`);
    button.setAttribute("aria-controls", "month-name month-income month-expense month-categories");
    button.addEventListener("click", () => selectMonth(index));

    const bars = document.createElement("span");
    bars.className = "bars";
    bars.setAttribute("aria-hidden", "true");
    for (const series of ["income", "expense"]) {
      const bar = document.createElement("span");
      bar.className = `bar ${series}`;
      bar.hidden = month[series] <= 0;
      bar.style.setProperty("--bar-height", `${Math.max(0, 100 * month[series] / maxAmount)}%`);
      bars.append(bar);
    }
    const label = document.createElement("span");
    label.className = "month-short";
    label.setAttribute("aria-hidden", "true");
    label.textContent = month.name.slice(0, 3).toLowerCase();
    button.append(bars, label);
    chart.append(button);
    return button;
  });

  let activeMonth;
  function selectMonth(index, announce = true) {
    activeMonth = index;
    const month = months[index];
    monthButtons.forEach((button, buttonIndex) => {
      const selected = index === buttonIndex;
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute("aria-pressed", String(selected));
    });

    byId("month-name").textContent = month.name;
    byId("month-income").textContent = money(month.income);
    byId("month-expense").textContent = money(month.expense);
    byId("month-operations").textContent = operationsLabel(month.operations);
    const ranked = [...month.categories].sort(([, left], [, right]) => right - left);
    const categories = ranked.slice(0, 5);
    if (ranked.length > 5) {
      categories.push(["Остальное", ranked.slice(5).reduce((total, [, value]) => total + value, 0)]);
    }
    const items = categories.map(([name, value]) => {
      const row = document.createElement("li");
      const category = document.createElement("span");
      const amount = document.createElement("span");
      category.textContent = name;
      amount.textContent = money(value);
      row.append(category, amount);
      return row;
    });
    if (!items.length) {
      const empty = document.createElement("li");
      empty.textContent = "За месяц нет записанных расходов.";
      items.push(empty);
    }
    byId("month-categories").replaceChildren(...items);
    if (announce) {
      byId("month-announcement").textContent = `${month.name}. ${operationsLabel(month.operations)}.`;
    }
  }

  chart.addEventListener("keydown", (event) => {
    const last = months.length - 1;
    const positions = {
      ArrowLeft: Math.max(0, activeMonth - 1),
      ArrowRight: Math.min(last, activeMonth + 1),
      Home: 0,
      End: last,
    };
    if (!Object.hasOwn(positions, event.key)) return;

    event.preventDefault();
    const next = positions[event.key];
    selectMonth(next);
    monthButtons[next].focus();
  });
  const latest = months.findLastIndex((month) => month.operations > 0);
  selectMonth(Math.max(0, latest), false);
}

function showDate(id, timestamp) {
  const element = byId(id);
  element.dateTime = new Date(timestamp).toISOString().slice(0, 10);
  element.textContent = fullDate.format(timestamp);
}

function renderFacts({ year, largestExpense, bestDay, spotlight }) {
  const dailyNet = bestDay.income - bestDay.expense;
  if (dailyNet <= 0) byId("best-title").textContent = "День с лучшим итогом";
  byId("best-net").textContent = `${signedNumber.format(dailyNet)}\u00a0₽`;
  showDate("best-date", bestDay.date);
  byId("best-breakdown").textContent = `${money(bestDay.income)} пришло, ${money(bestDay.expense)} ушло`;
  byId("best-sources").textContent = [...bestDay.sources].join(" + ");

  if (!largestExpense) {
    byId("largest-fact").hidden = true;
    byId("category-fact").hidden = true;
    byId("converter-title").closest("article").hidden = true;
    return;
  }

  byId("largest-amount").textContent = money(largestExpense.amount);
  const original = largestExpense.currency && largestExpense.currency !== "RUB"
    ? ` · ${number.format(largestExpense.nativeAmount)} ${largestExpense.currency}`
    : "";
  byId("largest-description").textContent = `${largestExpense.description?.trim() || largestExpense.category}${original}`;
  showDate("largest-date", largestExpense.date);
  byId("largest-category").textContent = largestExpense.category;
  byId("largest-account").textContent = largestExpense.account || "—";
  byId("cafe-total").textContent = money(spotlight.total);
  byId("cafe-count").textContent = `${operationsLabel(spotlight.count)} в категории «${spotlight.category}»`;
  byId("cafe-average").textContent = `В среднем ${money(spotlight.total / spotlight.count)} за раз.`;
  byId("equivalent-category-label").textContent = spotlight.category;

  const budgets = { largest: largestExpense.amount, year: year.expense, cafe: spotlight.total };
  const toyPrice = 3000;
  function showEquivalent(budget) {
    const count = Math.max(0, Math.floor(budget / toyPrice));
    byId("toy-count").textContent = withCount(count, {
      one: "вибратор", few: "вибратора", many: "вибраторов",
    });
    byId("toy-caption").textContent = `Из ${money(budget)} при условной цене ${money(toyPrice)} за штуку.`;
  }
  document.querySelectorAll('input[name="equivalent"]').forEach((choice) => {
    choice.addEventListener("change", () => showEquivalent(budgets[choice.value]));
  });
  showEquivalent(budgets.largest);
}

function renderReport(transactions, status) {
  byId("report").replaceChildren(byId("report-template").content.cloneNode(true));
  byId("report-status").textContent = status;
  byId("report-status").hidden = false;

  if (!transactions.length) {
    byId("empty-report").hidden = false;
    for (const selector of [".totals", ".months", ".facts"]) {
      byId("report").querySelector(selector).hidden = true;
    }
    byId("report-link").href = "#empty-report";
    return;
  }

  const summary = summarize(transactions);
  const { year, months } = summary;
  byId("year-income").textContent = money(year.income);
  byId("year-expense").textContent = money(year.expense);
  byId("year-operations").textContent = number.format(year.operations);
  byId("report-link").href = "#months";
  renderChart(months);
  renderFacts(summary);
}

async function loadReport(username, password) {
  // Use an explicit session for this page, independent of Flutter and browser cookies.
  const login = await fetch("/api/login", {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (login.status === 401 || login.status === 422) {
    byId("login-message").textContent = "Проверь логин и пароль.";
    return false;
  }
  if (!login.ok) throw new Error("Login failed");

  const { access_token: accessToken } = await login.json();
  if (typeof accessToken !== "string" || !accessToken) throw new Error("Missing session");

  const today = new Date().toISOString().slice(0, 10);
  const asOf = today < lastDay ? today : lastDay;
  const params = new URLSearchParams({ date_from: firstDay, date_to: asOf });
  const response = await fetch(`/api/transactions?${params}`, {
    credentials: "omit",
    cache: "no-store",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error("Transactions request failed");

  const { transactions } = await response.json();
  const start = Date.parse(firstDay);
  const end = Date.parse(asOf);
  const records = transactions.map(normalizeTransaction).filter(({ date }) => date >= start && date <= end);
  renderReport(records, `Данные по ${fullDate.format(end)} ${reportYear}`);
  return true;
}

if (location.protocol === "file:") {
  const demo = document.createElement("script");
  demo.src = "demo-data.js";
  demo.onload = () => renderReport(window.demoTransactions, "Вымышленные данные");
  document.head.append(demo);
} else {
  const form = byId("login-form");
  const button = byId("sign-in");
  byId("login").hidden = false;
  button.disabled = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    byId("login-message").textContent = "Загружаем итоги…";

    try {
      const username = byId("login-username").value.trim();
      const password = byId("login-password").value;
      byId("login-password").value = "";
      if (await loadReport(username, password)) {
        form.reset();
        byId("login").hidden = true;
        byId("sign-out").hidden = false;
        byId("report").focus();
      } else {
        byId("login-password").focus();
      }
    } catch {
      byId("report").replaceChildren();
      byId("login-message").textContent = "Не удалось загрузить итоги. Попробуй ещё раз.";
    } finally {
      button.disabled = false;
    }
  });

  byId("sign-out").addEventListener("click", () => {
    byId("report").replaceChildren();
    byId("report-status").textContent = "";
    byId("report-status").hidden = true;
    byId("sign-out").hidden = true;
    byId("login-message").textContent = "";
    byId("login").hidden = false;
    byId("report-link").href = "#login";
    byId("login-username").focus();
  });
}
