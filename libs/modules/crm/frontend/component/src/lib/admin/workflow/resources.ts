export const workflowModels = ["funnel", "stage", "task"] as const;
export type WorkflowModel = (typeof workflowModels)[number];

export const workflowRelations = [
  "funnels-to-stages",
  "funnels-to-tasks",
  "tasks-to-stages",
] as const;

export type WorkflowRelation = (typeof workflowRelations)[number];
