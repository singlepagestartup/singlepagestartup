import { createHash } from "node:crypto";
import type { IOpenRouterTool } from "@sps/shared-third-parties";
import type { IMcpMessageSource } from "./singlepagestartup-client";
import type { IProfileMcpCatalogSession } from "./catalog";

function hasAttachment(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return (
    ("attachment" in value && Number.isInteger(value.attachment)) ||
    Object.values(value).some(hasAttachment)
  );
}

export class WorkMcpSession {
  readonly tools: IOpenRouterTool[] = [];
  readonly discovery?: { guide: string; tools: IOpenRouterTool[] };
  readonly readOnlyTools = new Set<string>();
  private readonly targets = new Map<
    string,
    { serverId: string; name: string }
  >();

  constructor(
    private readonly session: IProfileMcpCatalogSession,
    private readonly authorize: (serverId: string) => Promise<void>,
    readonly authorityKey?: string,
    private readonly messageSource?: IMcpMessageSource,
  ) {
    for (const server of session.catalog.connected) {
      for (const tool of server.tools) {
        const digest = createHash("sha256")
          .update(JSON.stringify([server.id, tool.name]))
          .digest("hex")
          .slice(0, 16);
        const prefix = (server.id + "_" + tool.name)
          .replace(/[^a-zA-Z0-9_-]/g, "_")
          .slice(0, 47);
        const name = prefix + "_" + digest;
        if (this.targets.has(name)) {
          throw new Error("Configuration error. Duplicate profile MCP tool");
        }
        if (tool.annotations?.readOnlyHint === true)
          this.readOnlyTools.add(name);
        this.targets.set(name, { serverId: server.id, name: tool.name });
        this.tools.push({
          type: "function",
          function: {
            name,
            description: [
              server.title,
              tool.description || tool.title || tool.name,
            ].join(" — "),
            parameters: tool.inputSchema,
          },
        });
      }
    }

    // Advertise the SPS entry point until the model asks to use this server.
    // Other connectors and installations without the guide keep their own catalog.
    const guide = this.tools.find(({ function: fn }) => {
      const target = this.describe(fn.name);
      return (
        target?.serverId === "singlepagestartup" &&
        target.name === "project-guide" &&
        this.readOnlyTools.has(fn.name)
      );
    });
    if (guide) {
      this.discovery = {
        guide: guide.function.name,
        tools: this.tools.flatMap((tool) => {
          if (tool === guide)
            return [
              {
                ...tool,
                function: {
                  ...tool.function,
                  description:
                    "Call this to discover the connected SinglePageStartup tools for reading and editing records, articles, products, offers, attributes and pages. " +
                    tool.function.description,
                },
              },
            ];
          return this.describe(tool.function.name)?.serverId ===
            "singlepagestartup"
            ? []
            : [tool];
        }),
      };
    }
  }

  describe(name: string) {
    return this.targets.get(name);
  }

  async call(name: string, args: Record<string, unknown>) {
    const target = this.targets.get(name);
    if (!target) {
      throw new Error("Validation error. Unknown profile MCP tool");
    }
    await this.authorize(target.serverId);
    return this.session.callTool({
      ...target,
      arguments: args,
      ...(target.serverId === "singlepagestartup" &&
        target.name === "sdk-call" &&
        hasAttachment(args.props) &&
        this.messageSource && { messageSource: this.messageSource }),
    });
  }

  close() {
    return this.session.close();
  }
}
