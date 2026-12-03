import type { ISpsComponentBase } from "@sps/ui-adapter";
import type {
  IBillingAdminModel,
  IBillingAdminModelHrefs,
} from "../overview/interface";

export interface IComponentProps extends ISpsComponentBase {
  href: string;
  isActive: boolean;
  model?: IBillingAdminModel;
  modelHrefs: IBillingAdminModelHrefs;
}
