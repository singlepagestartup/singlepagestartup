import type { ISearchSelectOption } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import type { accessProducts } from "../../shared/access";
export const variant = "publication-select" as const;
export interface IComponentProps {
  language: "ru" | "en";
  products: ReturnType<typeof accessProducts>;
  selected: ISearchSelectOption[];
  onChange: (selection: ISearchSelectOption[]) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
