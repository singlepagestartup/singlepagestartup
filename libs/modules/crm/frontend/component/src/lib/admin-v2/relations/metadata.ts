export const associations = {
  funnel: { storeId: "ecommerce/store" },
} as const;

export const endpointColumns = {
  "tasks-to-tasks": ["taskId", "relatedTaskId"],
} as const;
