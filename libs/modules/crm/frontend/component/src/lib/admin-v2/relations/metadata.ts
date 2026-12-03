export const associations = {
  funnel: { storeId: "ecommerce/store" },
} as const;

export const endpointColumns = {
  "tasks-to-tasks": ["taskId", "relatedTaskId"],
  "tasks-to-stages-to-tasks-to-stages": [
    "sourceTaskToStageId",
    "targetTaskToStageId",
  ],
} as const;
