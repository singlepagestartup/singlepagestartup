import { demoWorkflows } from "../../../../crm/shared/demo-workflows";
import type { ICompany } from "./interface";

export const companies: ICompany[] = demoWorkflows.shops.map(
  (company, index) => ({
    ...company,
    slug: ["sever", "prisma"][index] ?? company.id,
    productCount: [12, 8][index] ?? 0,
    employeeCount: [4, 2][index] ?? 1,
  }),
);
