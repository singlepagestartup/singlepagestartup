import { Component as PublicationFilter } from "./publication-filter";
import { Component as StoreList } from "./store-list";
import { Component as StoreOverview } from "./store-overview";
import { Component as StoreForm } from "./store-form";
import { Component as StoreHeader } from "./store-header";
import { Component as DepositOption } from "./deposit-option";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as OfferEditor } from "./offer-editor/index";

export const variants = {
  "publication-filter": PublicationFilter,
  "store-list": StoreList,
  "store-overview": StoreOverview,
  "store-form": StoreForm,
  "store-header": StoreHeader,
  "deposit-option": DepositOption,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
  "offer-editor": OfferEditor,
};
