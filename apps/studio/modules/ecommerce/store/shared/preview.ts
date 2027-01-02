import { fn } from "storybook/test";
import { demoWorkflows } from "../../../crm/shared/demo-workflows";
import { companies, storeData } from "./fixture";
import type { IStoreProps } from "./store";
export const preview: IStoreProps = {
  data: storeData(companies[0], demoWorkflows, "en"),
  companies,
  en: true,
  page: "overview",
  navigate: fn(),
  update: fn(),
};
