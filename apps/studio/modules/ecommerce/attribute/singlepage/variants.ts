import { Component as StoreValues } from "./store-values";
import { Component as StoreOverview } from "./store-overview";
import { Component as StoreList } from "./store-list";
import { Component as StoreSelect } from "./store-select";
import { Component as StoreForm } from "./store-form";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Form } from "./admin-v2-form/index";
import { Component as AdminV2SelectInput } from "./admin-v2-select-input/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";

export const variants = {
  "store-values": StoreValues,
  "store-overview": StoreOverview,
  "store-list": StoreList,
  "store-select": StoreSelect,
  "store-form": StoreForm,
  "admin-v2-card": AdminV2Card,
  "admin-v2-form": AdminV2Form,
  "admin-v2-select-input": AdminV2SelectInput,
  "admin-v2-table": AdminV2Table,
};
