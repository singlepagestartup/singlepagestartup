import { demoWorkflows } from "../../../../crm/shared/demo-workflows";
import type { WorkflowFixture } from "../../../../crm/shared/workflows";
import type { ICompany } from "./interface";
import type { IStoreData, IProduct } from "./store";

const products: IProduct[] = [
  {
    id: "cover",
    title: "Иллюстрация для печати",
    slug: "illustration",
    price: "7900",
    type: "service",
    category: "Иллюстрации",
    description:
      "Индивидуальный рисунок для обложки, журнала или книги. После согласования передадим файл в печатном разрешении.",
  },
  {
    id: "portrait",
    title: "Портрет",
    slug: "portrait",
    price: "5400",
    type: "service",
    category: "Иллюстрации",
    description: "Цифровой портрет по фотографии.",
  },
  {
    id: "postcards",
    title: "Набор открыток",
    slug: "postcards",
    price: "1200",
    type: "product",
    category: "Печать",
    description: "Набор из шести открыток на плотной матовой бумаге.",
  },
];
const secondStore: IProduct[] = [
  {
    id: "advice",
    title: "Консультация дизайнера",
    slug: "consultation",
    price: "2900",
    type: "service",
    category: "Консультации",
    description: "Разберём макеты и предложим правки по оформлению.",
  },
  {
    id: "type",
    title: "Подбор шрифта",
    slug: "typography",
    price: "3400",
    type: "service",
    category: "Консультации",
    description: "Выберем пару шрифтов для сайта.",
  },
];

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
  // Snapshot the sold line once. Catalog edits must not change earlier sales.
  const orderLines: IStoreData["orderLines"] = {};
  for (const { order } of tasks) {
    if (!order) continue;
    const product = items.find((item) => item.title === order.title);
    if (product)
      orderLines[order.id] = { id: product.id, price: product.price };
  }
  return {
    company,
    orderLines,
    adminTitle: company.title,
    translations: { [language]: { title: company.title } },
    variant: "default",
    products: items,
    categories: [...new Set(items.map((x) => x.category))],
    attributeKeys: items.length ? ["Формат", "Материал"] : [],
    attributes: items.length ? ["Формат · A5", "Материал · Бумага"] : [],
    assignments: { bank: "", work: "" },
    crm: {
      shops: [{ id: company.id, title: company.title }],
      workflows: fixture.workflows.filter((w) => w.shopId === company.id),
      tasks,
      people: first ? fixture.people : fixture.people.slice(0, 1),
    },
  };
}
