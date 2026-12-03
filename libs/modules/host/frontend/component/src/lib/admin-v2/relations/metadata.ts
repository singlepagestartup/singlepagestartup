export const endpointColumns = {
  "widgets-to-external-widgets": ["widgetId", "externalWidgetId"],
} as const;

export const polymorphicEndpoints = {
  "widgets-to-external-widgets": {
    column: "externalWidgetId",
    name: "widget",
    discriminator: "externalModule",
    optionalModules: ["broadcast"],
  },
} as const;
