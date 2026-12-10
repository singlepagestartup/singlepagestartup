import { Component as Funnel } from "@sps/crm/models/funnel/frontend/component";
import { Component as Stage } from "@sps/crm/models/stage/frontend/component";
import { Component as Task } from "@sps/crm/models/task/frontend/component";
import type { WorkflowModel } from "./resources";

export const workflowModelComponents = {
  funnel: Funnel,
  stage: Stage,
  task: Task,
} satisfies Record<WorkflowModel, unknown>;
