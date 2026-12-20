export const associations = {} as const;

export const endpointColumns = {
  "tasks-to-tasks": ["taskId", "relatedTaskId"],
} as const;

// These association tables provide inspection; the generic editor is disabled.
export const relationForms = {
  "steps-to-inputs": false,
} as const;
