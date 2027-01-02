import { initialWallets } from "../../../billing/wallet";
import { demoWorkflows } from "../../../crm/shared/demo-workflows";
import type { WorkflowFixture } from "../../../crm/shared/workflows";
import type { ICompany } from "./interface";
import { ensureChats, type IStoreData, type IProduct } from "./store";
import { subtotal, statusLabel, type Payment, type Status } from "./order";

import {
  blankOffer,
  info,
  type Category,
  type AttributeKey,
  type Attribute,
} from "./catalog";
const imageBase =
  "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-";
const images = [
  "illustration-module-hierarchy-cool",
  "illustration-coordinated-agents-cool",
  "photography-moment-of-focus",
  "photography-project-progress-v1",
  "photography-work-in-motion",
].map((x) => imageBase + x + "-square.png");
const category = (
  id: string,
  title: string,
  description: string,
  index: number,
): Category => ({
  ...info(id, title, id),
  description,
  className: "",
  photos: [images[index]],
  widgets: [],
});
const categories = [
  category(
    "illustrations",
    "Иллюстрации",
    "Авторские работы для обложек, книг и журналов.",
    0,
  ),
  category("print", "Печать", "Печатная продукция мастерской.", 1),
  category(
    "consulting",
    "Консультации",
    "Помощь дизайнера и разбор макетов.",
    3,
  ),
];
const keys: AttributeKey[] = [
  { ...info("format", "Формат", "format"), type: "feature", field: "string" },
  {
    ...info("material", "Материал", "material"),
    type: "feature",
    field: "string",
  },
  {
    ...info("resolution", "Разрешение", "resolution"),
    type: "feature",
    field: "number",
    suffix: "dpi",
  },
];
const values: Attribute[] = ["A5", "Бумага", "300"].map((value, i) => ({
  id: keys[i].id + "-1",
  slug: keys[i].slug + "-1",
  adminTitle: value,
  variant: "default",
  keyId: keys[i].id,
  value,
  translations: { ru: value },
  currency: "",
}));
function sample(
  id: string,
  title: string,
  price: string,
  description: string,
  photos: string[],
  cat: number,
  attributes: number[],
  kind = "service",
): IProduct {
  return {
    ...blankOffer(id),
    ...info(id, title, id),
    description,
    kind,
    sku: "NW-" + id.toUpperCase(),
    prices: [{ currency: "RUB", amount: price }],
    photos,
    categoryIds: [categories[cat].id],
    attributeIds: attributes.map((i) => values[i].id),
    singleUnitPerOrder: kind === "service",
    workPaymentMode: kind === "service" ? "fixed-result" : "",
    funnelIds: cat === 0 ? ["illustration"] : [],
  };
}
const cover = sample(
  "cover",
  "Иллюстрация для печати",
  "7900",
  "Индивидуальный рисунок для обложки, журнала или книги. После согласования передадим файл в печатном разрешении.",
  images.slice(0, 2),
  0,
  [0, 2],
);
cover.prices.push({ currency: "USD", amount: "95" });
cover.shortDescription = "Авторская иллюстрация для вашего издания.";
cover.formula = "unit_price * quantity";
cover.widgets = [
  {
    id: "cover-process",
    type: "content-feature-split",
    title: "От эскиза до печати",
    body: "Пришлите размеры и описание сюжета. Обсудим эскиз в чате и подготовим финальный файл.",
    image: images[1],
  },
];
const products = [
  cover,
  sample(
    "portrait",
    "Портрет",
    "5400",
    "Цифровой портрет по фотографии.",
    [images[2]],
    0,
    [2],
  ),
  sample(
    "postcards",
    "Набор открыток",
    "1200",
    "Набор из шести открыток на плотной матовой бумаге.",
    [images[1]],
    1,
    [0, 1],
    "physical",
  ),
];
const secondStore = [
  sample(
    "advice",
    "Консультация дизайнера",
    "2900",
    "Разберём макеты и дадим правки по оформлению.",
    [images[3]],
    2,
    [],
  ),
  sample(
    "type",
    "Подбор шрифта",
    "3400",
    "Выберем пару шрифтов для сайта.",
    [images[4]],
    2,
    [],
  ),
];
export function snapshot(product: IProduct, quantity = 1) {
  return {
    id: product.id,
    price: product.prices[0].amount,
    currency: product.prices[0].currency,
    title: product.title,
    description: product.description ?? "",
    sku: product.sku,
    photo: product.photos[0],
    quantity,
  };
}
export const companies: ICompany[] = demoWorkflows.shops.map(
  (company, index) => ({
    ...company,
    slug: ["sever", "prisma"][index] ?? company.id,
    productCount: index ? secondStore.length : products.length,
    employeeCount: index ? 1 : demoWorkflows.people.length,
  }),
);

export function storeData(
  company: ICompany,
  fixture: WorkflowFixture,
  language: string,
): IStoreData {
  const first = company.id === "forma";
  const items = first ? products : company.id === "prisma" ? secondStore : [];
  const tasks = fixture.tasks.filter((t) => t.shopId === company.id);
  // An order keeps its original lines even if a task is unlinked or its offer changes.
  const orders: IStoreData["orders"] = [];
  for (const task of tasks) {
    const { order } = task;
    if (!order || orders.some((x) => x.id === order.id)) continue;
    const product = items.find((item) => item.title === order.title);
    const lines =
      order.id === "ЗК-514"
        ? [
            snapshot(products[2], 2),
            snapshot(products[0]),
            snapshot(products[1]),
          ]
        : product
          ? [snapshot(product)]
          : [];
    const date = task.history[0]?.at ?? task.updatedAt;
    const state: Status =
      order.id === "ЗК-514"
        ? "paid"
        : order.state === "Ожидает оплаты"
          ? "paying"
          : "new";
    const payment = examplePayment(order.id, state, lines, date);
    orders.push({
      ...order,
      state,
      payment,
      customer: task.customer,
      date,
      workflowId: task.workflowId,
      items: lines,
    });
  }
  const store: IStoreData = {
    chats: {},
    company,
    orders,
    adminTitle: company.title,
    translations: { [language]: { title: company.title } },
    variant: "default",
    products: items,
    categories: categories.filter((c) =>
      items.some((i) => i.categoryIds.includes(c.id)),
    ),
    attributeKeys: first ? keys : [],
    attributes: first ? values : [],
    assignments: { bank: "", work: "" },
    hasUsdRevenueBank:
      first &&
      initialWallets(language === "en", true).some(
        ({ bank, assignments }) =>
          bank &&
          assignments?.some(
            ({ role, code }) => role === "revenue" && code === "USD",
          ),
      ),
    crm: {
      shops: [{ id: company.id, title: company.title }],
      workflows: fixture.workflows.filter((w) => w.shopId === company.id),
      tasks,
      people: first ? fixture.people : fixture.people.slice(0, 1),
    },
  };
  store.crm.tasks = tasks.map((task) => {
    const row = orders.find((o) => o.id === task.order?.id);
    return row && task.order
      ? {
          ...task,
          order: {
            ...task.order,
            state: statusLabel(row.state, language === "en"),
          },
        }
      : task;
  });
  store.chats = ensureChats(store);
  return store;
}

function examplePayment(
  id: string,
  state: Status,
  lines: IStoreData["orders"][number]["items"],
  date: string,
): Payment | undefined {
  if (!lines.length || (state !== "paid" && state !== "paying")) return;
  const paid = state === "paid";
  const currency = lines[0].currency;
  const amount = subtotal(lines, currency);
  const number = id.replace(/^ЗК-/, "");
  const after = (minutes: number) =>
    new Date(Date.parse(date) + minutes * 60000).toISOString();
  return {
    intent: {
      id: "PI-" + number,
      amount,
      currency,
      status: paid ? "succeeded" : "requires_action",
    },
    invoice: {
      id: "INV-" + number,
      date: after(1),
      provider: paid ? "wallet" : "stripe",
      status: paid ? "paid" : "open",
      amount,
    },
    ...(paid && {
      transaction: {
        id: "TX-" + number,
        state: "posted",
        kind: "transfer",
        operationType: "checkout",
        amount,
        date: after(2),
      },
      receipt: { id: "RC-" + number, date: after(3) },
    }),
  };
}
