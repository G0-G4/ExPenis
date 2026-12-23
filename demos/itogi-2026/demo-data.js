"use strict";

const monthBudgets = [
  { name: "Январь", short: "янв", income: 126000, expense: 74600, operations: 42, food: 14200, extra: ["Кафе", 8290] },
  { name: "Февраль", short: "фев", income: 118000, expense: 68900, operations: 38, food: 13600, extra: ["Транспорт", 7600] },
  { name: "Март", short: "мар", income: 133000, expense: 92500, operations: 55, food: 17900, extra: ["Покупки", 22600] },
  { name: "Апрель", short: "апр", income: 123000, expense: 80400, operations: 46, food: 15300, extra: ["Кафе", 11200] },
  { name: "Май", short: "май", income: 141000, expense: 109700, operations: 61, food: 16100, extra: ["Путешествия", 38900] },
  { name: "Июнь", short: "июн", income: 125000, expense: 86200, operations: 48, food: 16800, extra: ["Транспорт", 12300] },
  { name: "Июль", short: "июл", income: 159000, expense: 134800, operations: 67, food: 16800, extra: ["Путешествия", 52200] },
  { name: "Август", short: "авг", income: 128000, expense: 72700, operations: 40, food: 13300, extra: ["Кафе", 9400] },
  { name: "Сентябрь", short: "сен", income: 138000, expense: 88100, operations: 53, food: 17200, extra: ["Покупки", 15800] },
  { name: "Октябрь", short: "окт", income: 131000, expense: 96500, operations: 55, food: 18000, extra: ["Покупки", 21100] },
  { name: "Ноябрь", short: "ноя", income: 136000, expense: 83700, operations: 49, food: 16700, extra: ["Кафе", 12300] },
  { name: "Декабрь", short: "дек", income: 167000, expense: 121400, operations: 72, food: 19800, extra: ["Подарки", 35600] },
];

function splitExpenses(category, total, count, firstDay) {
  const base = Math.floor(total / count);
  const largerPayments = total % count;
  return Array.from({ length: count }, (_, index) => ({
    type: "expense",
    category,
    amount: base + Number(index < largerPayments),
    day: (firstDay - 1 + index * 3) % 28 + 1,
  }));
}

window.demoTransactions = monthBudgets.flatMap((budget, monthIndex) => {
  const salary = Math.floor(budget.income * 7 / 10);
  const bonus = budget.short === "дек" ? 39000 : 0;
  const pay = [
    { type: "income", amount: salary, day: 10, description: "Зарплата" },
    { type: "income", amount: budget.income - salary - bonus, day: 25, description: "Аванс" },
  ];
  if (bonus > 0) {
    pay.push({ type: "income", amount: bonus, day: 10, description: "Годовая премия" });
  }

  const rent = { type: "expense", category: "Жильё", amount: 31500, day: 5 };
  const foodCount = Math.floor(budget.operations / 3);
  const food = splitExpenses("Продукты", budget.food, foodCount, 2);
  const [extraCategory, extraAmount] = budget.extra;
  const extras = budget.short === "июл"
    ? [{
        type: "expense",
        category: extraCategory,
        amount: extraAmount,
        day: 12,
        description: "Билеты в Стамбул на двоих",
        account: "Основная карта •• 2048",
      }]
    : splitExpenses(extraCategory, extraAmount, Math.floor(budget.operations / 5), 3);
  const otherCount = budget.operations - pay.length - 1 - food.length - extras.length;
  const otherAmount = budget.expense - rent.amount - budget.food - extraAmount;
  const rest = splitExpenses("Остальное", otherAmount, otherCount, 4);

  return [...pay, rent, ...food, ...extras, ...rest]
    .map(({ day, ...transaction }) => ({
      ...transaction,
      date: Date.UTC(2026, monthIndex, day),
    }))
    .sort((left, right) => left.date - right.date);
});
