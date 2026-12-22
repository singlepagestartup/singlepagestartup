import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as Find } from "./find";
import { Component as AdminV2Table } from "./admin-v2/table";

import { Component as AdminV2Form } from "./admin-v2/form";

export const variants = {
  "admin-v2-form": AdminV2Form,
  "admin-v2-table": AdminV2Table,
  hidden: Hidden,
  find: Find,
};
