import type {
  PromptCallback,
  ReadResourceCallback,
  ReadResourceTemplateCallback,
  ResourceMetadata,
  ResourceTemplate,
  ToolCallback,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import type {
  AnySchema,
  ZodRawShapeCompat,
} from "@modelcontextprotocol/sdk/server/zod-compat.js";
import { isCompletable } from "@modelcontextprotocol/sdk/server/completable.js";
import { ZodOptional } from "zod";
import type {
  IMcpCatalog,
  IMcpCatalogSource,
  IMcpDefinition,
  IMcpHandlerFactory,
  IMcpPromptConfig,
  IMcpPromptDefinition,
  IMcpResourceDefinition,
  IMcpResourceTemplateDefinition,
  IMcpStartup,
  IMcpToolConfig,
  IMcpToolDefinition,
  TMcpCapability,
  TMcpHandler,
} from "./types";

function registrationHandler<Handler extends (...args: never[]) => unknown>(
  handler: TMcpHandler<Handler>,
): Handler {
  return typeof handler === "function" ? handler : handler.createHandler();
}

export function defineTool<
  InputArgs extends ZodRawShapeCompat | AnySchema | undefined = undefined,
  OutputArgs extends ZodRawShapeCompat | AnySchema =
    ZodRawShapeCompat | AnySchema,
>(
  name: string,
  config: IMcpToolConfig<InputArgs, OutputArgs>,
  handler: ToolCallback<NoInfer<InputArgs>>,
): IMcpToolDefinition<InputArgs, OutputArgs>;
export function defineTool<
  InputArgs extends ZodRawShapeCompat | AnySchema | undefined = undefined,
  OutputArgs extends ZodRawShapeCompat | AnySchema =
    ZodRawShapeCompat | AnySchema,
>(
  name: string,
  config: IMcpToolConfig<InputArgs, OutputArgs>,
  handler: IMcpHandlerFactory<ToolCallback<NoInfer<InputArgs>>>,
): IMcpToolDefinition<
  InputArgs,
  OutputArgs,
  IMcpHandlerFactory<ToolCallback<InputArgs>>
>;
export function defineTool<
  InputArgs extends ZodRawShapeCompat | AnySchema | undefined = undefined,
  OutputArgs extends ZodRawShapeCompat | AnySchema =
    ZodRawShapeCompat | AnySchema,
>(
  name: string,
  config: IMcpToolConfig<InputArgs, OutputArgs>,
  handler: TMcpHandler<ToolCallback<NoInfer<InputArgs>>>,
): IMcpToolDefinition<
  InputArgs,
  OutputArgs,
  TMcpHandler<ToolCallback<InputArgs>>
> {
  return {
    kind: "tool",
    name,
    config,
    handler,
    register(server) {
      server.registerTool<OutputArgs, InputArgs>(
        name,
        config,
        registrationHandler<ToolCallback<InputArgs>>(handler),
      );
    },
  };
}

interface IPromptRegistrar {
  registerPrompt<Args extends ZodRawShapeCompat | undefined>(
    name: string,
    config: IMcpPromptConfig<Args>,
    handler: PromptCallback<Args>,
  ): void;
}

export function definePrompt<
  Args extends ZodRawShapeCompat | undefined = undefined,
>(
  name: string,
  config: IMcpPromptConfig<Args>,
  handler: PromptCallback<NoInfer<Args>>,
): IMcpPromptDefinition<Args>;
export function definePrompt<
  Args extends ZodRawShapeCompat | undefined = undefined,
>(
  name: string,
  config: IMcpPromptConfig<Args>,
  handler: IMcpHandlerFactory<PromptCallback<NoInfer<Args>>>,
): IMcpPromptDefinition<Args, IMcpHandlerFactory<PromptCallback<Args>>>;
export function definePrompt<
  Args extends ZodRawShapeCompat | undefined = undefined,
>(
  name: string,
  config: IMcpPromptConfig<Args>,
  handler: TMcpHandler<PromptCallback<NoInfer<Args>>>,
): IMcpPromptDefinition<Args, TMcpHandler<PromptCallback<Args>>> {
  const supportsCompletions = Object.values(config.argsSchema ?? {}).some(
    (field) =>
      isCompletable(field instanceof ZodOptional ? field.unwrap() : field),
  );

  return {
    kind: "prompt",
    name,
    config,
    handler,
    supportsCompletions,
    register(server) {
      // SDK 1.32.2 also accepts an extra-only callback with no argsSchema.
      // Its declared registerPrompt generic is limited to raw schema shapes.
      const registrar = server as IPromptRegistrar;
      registrar.registerPrompt<Args>(
        name,
        config,
        registrationHandler<PromptCallback<Args>>(handler),
      );
    },
  };
}

export function defineResource(
  name: string,
  uri: string,
  config: ResourceMetadata,
  handler: ReadResourceCallback,
): IMcpResourceDefinition;
export function defineResource(
  name: string,
  uri: string,
  config: ResourceMetadata,
  handler: IMcpHandlerFactory<ReadResourceCallback>,
): IMcpResourceDefinition<IMcpHandlerFactory<ReadResourceCallback>>;
export function defineResource(
  name: string,
  uri: string,
  config: ResourceMetadata,
  handler: TMcpHandler<ReadResourceCallback>,
): IMcpResourceDefinition<TMcpHandler<ReadResourceCallback>> {
  const canonicalUri = URL.parse(uri)?.href;
  if (!canonicalUri) {
    throw new Error(`Invalid MCP resource URI: ${uri}`);
  }

  return {
    kind: "resource",
    name,
    uri: canonicalUri,
    config,
    handler,
    register(server) {
      server.registerResource(
        name,
        canonicalUri,
        config,
        registrationHandler<ReadResourceCallback>(handler),
      );
    },
  };
}

export function defineResourceTemplate(
  name: string,
  template: ResourceTemplate,
  config: ResourceMetadata,
  handler: ReadResourceTemplateCallback,
): IMcpResourceTemplateDefinition;
export function defineResourceTemplate(
  name: string,
  template: ResourceTemplate,
  config: ResourceMetadata,
  handler: IMcpHandlerFactory<ReadResourceTemplateCallback>,
): IMcpResourceTemplateDefinition<
  IMcpHandlerFactory<ReadResourceTemplateCallback>
>;
export function defineResourceTemplate(
  name: string,
  template: ResourceTemplate,
  config: ResourceMetadata,
  handler: TMcpHandler<ReadResourceTemplateCallback>,
): IMcpResourceTemplateDefinition<TMcpHandler<ReadResourceTemplateCallback>> {
  const supportsCompletions = template.uriTemplate.variableNames.some((name) =>
    Boolean(template.completeCallback(name)),
  );

  return {
    kind: "resourceTemplate",
    name,
    uriTemplate: template.uriTemplate.toString(),
    template,
    config,
    handler,
    supportsCompletions,
    register(server) {
      server.registerResource(
        name,
        template,
        config,
        registrationHandler<ReadResourceTemplateCallback>(handler),
      );
    },
  };
}

function registrationKey(definition: IMcpDefinition) {
  const identifier =
    definition.kind === "resource" ? definition.uri : definition.name;
  return `${definition.kind}:${identifier}`;
}

function uniqueDefinitions(definitions: readonly IMcpDefinition[]) {
  const registrations = new Map<string, IMcpDefinition>();
  const resourceNames = new Set<string>();
  const resourceUris = new Set<string>();

  for (const definition of definitions) {
    const key = registrationKey(definition);

    if (!definition.name.trim()) {
      throw new Error(
        `Invalid MCP registration ${key}: name must not be empty`,
      );
    }

    if (registrations.has(key)) {
      throw new Error(`Duplicate MCP registration ${key}`);
    }
    registrations.set(key, definition);

    if (
      definition.kind === "resource" ||
      definition.kind === "resourceTemplate"
    ) {
      if (resourceNames.has(definition.name)) {
        throw new Error(`Duplicate MCP resource name ${definition.name}`);
      }

      const uri =
        definition.kind === "resource"
          ? definition.uri
          : definition.uriTemplate;
      if (resourceUris.has(uri)) {
        throw new Error(`Duplicate MCP ${definition.kind} URI ${uri}`);
      }

      resourceNames.add(definition.name);
      resourceUris.add(uri);
    }
  }

  return registrations;
}

function catalogCapabilities(definitions: readonly IMcpDefinition[]) {
  const capabilities: Partial<Record<TMcpCapability, true>> = {};

  if (
    definitions.some(
      ({ kind }) => kind === "resource" || kind === "resourceTemplate",
    )
  ) {
    capabilities.resources = true;
  }
  if (definitions.some(({ kind }) => kind === "tool")) {
    capabilities.tools = true;
  }
  if (definitions.some(({ kind }) => kind === "prompt")) {
    capabilities.prompts = true;
  }
  if (
    definitions.some(
      (definition) =>
        (definition.kind === "prompt" ||
          definition.kind === "resourceTemplate") &&
        definition.supportsCompletions,
    )
  ) {
    capabilities.completions = true;
  }

  return capabilities;
}

export function composeMcpCatalog(
  base: IMcpCatalogSource,
  startup: IMcpStartup = {},
): IMcpCatalog {
  const registrations = uniqueDefinitions(base.definitions);
  const overridden = new Set<string>();

  for (const definition of startup.override ?? []) {
    const key = registrationKey(definition);
    const inherited = registrations.get(key);

    if (!inherited) {
      throw new Error(`Unknown MCP override ${key}`);
    }
    if (overridden.has(key)) {
      throw new Error(`Repeated MCP override ${key}`);
    }
    if (definition.name !== inherited.name) {
      throw new Error(
        `Invalid MCP override ${key}: name must remain ${inherited.name}`,
      );
    }

    registrations.set(key, definition);
    overridden.add(key);
  }

  for (const definition of startup.add ?? []) {
    const key = registrationKey(definition);
    if (registrations.has(key)) {
      throw new Error(`Duplicate MCP registration ${key}`);
    }

    registrations.set(key, definition);
  }

  const definitions = Array.from(registrations.values());
  uniqueDefinitions(definitions);

  const instructions = (startup.instructions ?? []).filter((block) =>
    block.trim(),
  );

  return {
    definitions,
    instructions: [base.instructions, ...instructions]
      .filter(Boolean)
      .join("\n\n"),
    capabilities: catalogCapabilities(definitions),
  };
}
