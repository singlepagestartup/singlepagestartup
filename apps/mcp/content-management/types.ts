import type {
  McpServer,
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
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

type TMcpToolSchema = ZodRawShapeCompat | AnySchema;

export interface IMcpHandlerFactory<Handler> {
  createHandler(): Handler;
}

export type TMcpHandler<Handler> = Handler | IMcpHandlerFactory<Handler>;

interface IMcpRegistration {
  readonly name: string;
  register(server: McpServer): void;
}

interface IMcpToolRegistration extends IMcpRegistration {
  readonly kind: "tool";
}

interface IMcpPromptRegistration extends IMcpRegistration {
  readonly kind: "prompt";
  readonly supportsCompletions: boolean;
}

interface IMcpResourceRegistration extends IMcpRegistration {
  readonly kind: "resource";
  readonly uri: string;
}

interface IMcpResourceTemplateRegistration extends IMcpRegistration {
  readonly kind: "resourceTemplate";
  readonly uriTemplate: string;
  readonly supportsCompletions: boolean;
}

export type IMcpDefinition =
  | IMcpToolRegistration
  | IMcpPromptRegistration
  | IMcpResourceRegistration
  | IMcpResourceTemplateRegistration;

export interface IMcpToolConfig<
  InputArgs extends TMcpToolSchema | undefined,
  OutputArgs extends TMcpToolSchema,
> {
  title?: string;
  description?: string;
  inputSchema?: InputArgs;
  outputSchema?: OutputArgs;
  annotations?: ToolAnnotations;
  _meta?: Record<string, unknown>;
}

export interface IMcpToolDefinition<
  InputArgs extends TMcpToolSchema | undefined,
  OutputArgs extends TMcpToolSchema,
  Handler extends TMcpHandler<ToolCallback<InputArgs>> =
    ToolCallback<InputArgs>,
> extends IMcpToolRegistration {
  readonly config: IMcpToolConfig<InputArgs, OutputArgs>;
  readonly handler: Handler;
}

export interface IMcpPromptConfig<Args extends ZodRawShapeCompat | undefined> {
  title?: string;
  description?: string;
  argsSchema?: Args;
}

export interface IMcpPromptDefinition<
  Args extends ZodRawShapeCompat | undefined,
  Handler extends TMcpHandler<PromptCallback<Args>> = PromptCallback<Args>,
> extends IMcpPromptRegistration {
  readonly config: IMcpPromptConfig<Args>;
  readonly handler: Handler;
}

export interface IMcpResourceDefinition<
  Handler extends TMcpHandler<ReadResourceCallback> = ReadResourceCallback,
> extends IMcpResourceRegistration {
  readonly config: ResourceMetadata;
  readonly handler: Handler;
}

export interface IMcpResourceTemplateDefinition<
  Handler extends TMcpHandler<ReadResourceTemplateCallback> =
    ReadResourceTemplateCallback,
> extends IMcpResourceTemplateRegistration {
  readonly template: ResourceTemplate;
  readonly config: ResourceMetadata;
  readonly handler: Handler;
}

export interface IMcpCatalogSource {
  readonly definitions: readonly IMcpDefinition[];
  readonly instructions: string;
}

export interface IMcpStartup {
  readonly add?: readonly IMcpDefinition[];
  readonly override?: readonly IMcpDefinition[];
  readonly instructions?: readonly string[];
}

export type TMcpCapability = "resources" | "tools" | "prompts" | "completions";

export interface IMcpCatalog extends IMcpCatalogSource {
  readonly capabilities: Readonly<Partial<Record<TMcpCapability, true>>>;
}
