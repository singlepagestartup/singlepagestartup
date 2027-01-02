import type { IStoreData } from "./store";
export interface CompanyValues extends Pick<
  IStoreData,
  "adminTitle" | "variant" | "translations" | "assignments"
> {
  title: string;
  slug: string;
}
export function companyFields(
  data: IStoreData,
  { title, slug, ...rest }: CompanyValues,
) {
  return {
    ...rest,
    company: { ...data.company, title, slug },
    crm: { ...data.crm, shops: [{ id: data.company.id, title }] },
  };
}
