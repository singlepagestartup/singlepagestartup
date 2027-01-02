import { AI_AGENT_MAX_TOOL_ROUNDS } from "@sps/shared-utils";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { McpToolResultTooLarge } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/mcp/singlepagestartup-client";
import {
  ExaMcpError,
  exaSearchSources,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/mcp/exa-client";
import type { ICustomerWorkRun } from "@sps/rbac/models/subject/sdk/model";
import {
  publicMcpParameters,
  publicMcpResult,
  publicMcpSchemaFields,
  type IAiExecutionActionStep,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ai-execution-action";
import type {
  IOpenRouterRequestMessage,
  IOpenRouterToolCall,
} from "@sps/shared-third-parties";
import type { IExecution, Service as Execution } from "../index";
import {
  workResponseState,
  type TWorkResponseState,
} from "@sps/shared-third-parties";

type TCustomerWork = Execution["modules"]["rbac"]["subject"]["customerWork"];
type TSession = Pick<
  NonNullable<Awaited<ReturnType<TCustomerWork["openMcpForRun"]>>>,
  "tools" | "describe" | "call" | "close" | "authorityKey" | "discovery"
> & { readOnlyTools?: ReadonlySet<string> };
const exchangeSchema = z.object({
  call: z.object({
    id: z.string(),
    type: z.literal("function"),
    function: z.object({ name: z.string(), arguments: z.string() }),
  }),
  result: z.string(),
  readOnly: z.literal(true).optional(),
  responseState: workResponseState.optional(),
});
type TExchange = z.infer<typeof exchangeSchema>;

export interface IMcpRound {
  stepKey: string;
  digest: string;
  session: TSession;
  tools: TSession["tools"];
  exchanges: TExchange[];
  publicSearchInput?: Omit<
    NonNullable<Awaited<ReturnType<TCustomerWork["openPublicSearchForRun"]>>>,
    "session"
  >;
}

export interface IMcpAdvice {
  stageId: string;
  publicationId: string;
  history: IOpenRouterRequestMessage[];
  responseStates?: Record<string, TWorkResponseState>;
  evidence: string;
}

export interface IPublicSearchAdvice {
  stageId: string;
  publicationId: string | null;
  sources: z.infer<typeof exaSearchSources>;
}

function readPublicSearchSources(exchange: TExchange) {
  const result = z
    .object({
      isError: z.boolean(),
      structuredContent: z.object({ sources: exaSearchSources }).optional(),
    })
    .safeParse(JSON.parse(exchange.result)).data;
  return result?.isError === false
    ? (result.structuredContent?.sources ?? [])
    : [];
}

export function citePublicSearchSources(
  text: string,
  advice: IPublicSearchAdvice,
) {
  const clean = text
    .replace(/\[\[[^\r\n]*?\]\]/gu, "")
    .replace(/!?\[([^\[\]]*)\]\([^\r\n]*?\)/gu, "$1")
    .replace(/(?:https?:\/\/|www\.)[^\s<>]+/giu, "")
    .replace(/^[\t ]*(?:`{3,}|~{3,}).*$/gmu, "")
    .replace(/[\[\]<>\\]/gu, "")
    .trim();
  if (!clean || !advice.sources.length) {
    return clean;
  }
  const heading = /\p{Script=Cyrillic}/u.test(clean) ? "Источники" : "Sources";
  const citations = advice.sources.map(({ title, url }) => {
    const label = title.replace(/[^\p{L}\p{M}\p{N} .,'’“”!?+-]/gu, "").trim();
    return `- [${label || new URL(url).hostname}](${url})`;
  });
  return [clean, "", heading, ...citations].join("\n");
}

export class McpWork {
  constructor(private readonly service: Execution) {}

  async publish(execution: IExecution) {
    const record = JSON.parse(execution.result?.text || "null");
    if (!record?.step) {
      return;
    }
    await this.service.modules.rbac.subject.customerWork.recordMcpStep({
      storeId: execution.storeId,
      taskId: execution.taskId,
      eventId: execution.eventId,
      ...(execution.messageId && { messageId: execution.messageId }),
      assigneeId: execution.executorId,
      assignmentRevision: execution.assignmentRevision,
      stageId: execution.stageId,
      publicationId: execution.publicationId,
      model: execution.model,
      step: { ...record.step, id: execution.id },
    });
  }

  async plan(
    input: ICustomerWorkRun,
    perform: (round: IMcpRound, advice: IMcpAdvice) => Promise<IExecution>,
  ): Promise<{ blocked?: IExecution; advice?: IMcpAdvice }> {
    const session =
      await this.service.modules.rbac.subject.customerWork.openMcpForRun(input);
    if (!session) {
      return {};
    }
    try {
      if (!session.tools.length) {
        return {};
      }
      const { task } = await this.service.modules.crm.task.getWork({
        ...input,
        ...(input.messageId
          ? { eventId: undefined, acceptedMessageId: input.messageId }
          : input.stageEntry && {
              eventId: undefined,
              acceptedEventId: input.eventId,
            }),
        expectedAssignmentRevision: input.assignmentRevision,
      });
      return await this.runSession(
        session,
        [
          input.assigneeId,
          input.assignmentRevision,
          task.stageId,
          task.publicationId,
        ],
        {
          stageId: task.stageId,
          publicationId: task.publicationId,
          history: [],
          evidence: "",
        },
        perform,
      );
    } finally {
      await session.close();
    }
  }

  async runSession<
    TAdvice extends Pick<IMcpAdvice, "history" | "evidence" | "responseStates">,
    TResult extends Pick<IExecution, "requestDigest" | "state" | "result">,
  >(
    session: TSession,
    scope: readonly (string | number | null)[],
    advice: TAdvice,
    perform: (
      round: IMcpRound,
      advice: TAdvice,
    ) => Promise<TResult | { reply: TResult }>,
  ): Promise<{ blocked?: TResult; advice?: TAdvice; reply?: TResult }> {
    const exchanges: TExchange[] = [];
    const catalog = [...session.tools].sort((a, b) =>
      a.function.name.localeCompare(b.function.name),
    );

    for (let index = 0; index < AI_AGENT_MAX_TOOL_ROUNDS; index++) {
      const discovery = session.discovery;
      const tools =
        discovery &&
        !exchanges.some(({ call }) => call.function.name === discovery.guide)
          ? discovery.tools
          : session.tools;
      const stepKey = `mcp-tools-${index + 1}`;
      const digest = createHash("sha256")
        .update(
          JSON.stringify([
            ...scope,
            session.authorityKey,
            catalog,
            ...(discovery ? [discovery.tools] : []),
            exchanges,
          ]),
        )
        .digest("hex");
      const execution = await perform(
        { stepKey, digest, exchanges, session, tools },
        advice,
      );
      if ("reply" in execution) return execution;
      if (execution.state !== "delivered") {
        return { blocked: execution };
      }
      if (execution.requestDigest !== digest) {
        // An action may already have run with the earlier connection. Do not replay it or reuse its output.
        return {};
      }
      const exchange = exchangeSchema
        .nullable()
        .parse(JSON.parse(execution.result!.text));
      if (!exchange) {
        break;
      }
      exchanges.push(exchange);
      if (exchange.responseState) {
        const states = (advice.responseStates ??= Object.create(null));
        states[exchange.call.id] = exchange.responseState;
      }
      advice.history.push(
        { role: "assistant", content: "", tool_calls: [exchange.call] },
        {
          role: "tool",
          tool_call_id: exchange.call.id,
          content: exchange.result,
        },
      );
    }
    advice.evidence = JSON.stringify(
      exchanges.map(({ call, result }) => ({
        tool: call.function.name,
        result,
      })),
    );
    return exchanges.length ? { advice } : {};
  }

  async planPublicSearch(
    input: ICustomerWorkRun,
    replyOnlyStageOutput: boolean,
    perform: (round: IMcpRound) => Promise<IExecution>,
  ): Promise<{ blocked?: IExecution; advice?: IPublicSearchAdvice }> {
    const configured =
      await this.service.modules.rbac.subject.customerWork.openPublicSearchForRun(
        input,
        replyOnlyStageOutput,
      );
    if (!configured) {
      return {};
    }
    const { session, ...publicSearchInput } = configured;
    try {
      if (!session.tools.length) {
        return {};
      }
      const { task } = await this.service.modules.crm.task.getWork({
        ...input,
        ...(input.messageId && {
          eventId: undefined,
          acceptedMessageId: input.messageId,
        }),
        expectedAssignmentRevision: input.assignmentRevision,
      });
      const digest = createHash("sha256")
        .update(
          JSON.stringify([
            input.assigneeId,
            input.assignmentRevision,
            task.stageId,
            task.publicationId,
            session.authorityKey,
            session.tools,
            publicSearchInput,
          ]),
        )
        .digest("hex");
      const execution = await perform({
        stepKey: "mcp-tools-public-search",
        digest,
        session,
        tools: session.tools,
        exchanges: [],
        publicSearchInput,
      });
      if (execution.state === "failed") {
        return {
          advice: {
            stageId: task.stageId,
            publicationId: task.publicationId,
            sources: [],
          },
        };
      }
      if (execution.state !== "delivered") {
        return { blocked: execution };
      }
      if (execution.requestDigest !== digest) {
        return {};
      }
      const exchange = exchangeSchema
        .nullable()
        .parse(JSON.parse(execution.result!.text));
      if (!exchange) {
        return {};
      }
      const sources = readPublicSearchSources(exchange);
      return {
        advice: {
          stageId: task.stageId,
          publicationId: task.publicationId,
          sources,
        },
      };
    } finally {
      await session.close();
    }
  }

  async call(
    round: IMcpRound,
    calls: IOpenRouterToolCall[] | undefined,
    responseState?: TWorkResponseState,
  ): Promise<string> {
    if (!calls?.length || calls.length !== 1) {
      return "null";
    }
    const [call] = calls;
    if (
      !round.tools.some((tool) => tool.function.name === call.function.name)
    ) {
      return "null";
    }
    const target = round.session.describe(call.function.name);
    if (!target) {
      return "null";
    }
    if (round.exchanges.some((previous) => previous.call.id === call.id))
      return "null";
    const startedAt = new Date().toISOString();
    const step: IAiExecutionActionStep = {
      id: call.id,
      kind: "mcp",
      serverId: target.serverId,
      toolName: target.name,
      label: target.name,
      status: "failed",
      startedAt,
    };
    let result: string;
    let readOnly = false;
    try {
      const args = z
        .record(z.string(), z.unknown())
        .parse(JSON.parse(call.function.arguments));
      const repeated = round.exchanges.some(({ call: previous, readOnly }) => {
        if (
          readOnly ||
          round.session.readOnlyTools?.has(call.function.name) ||
          previous.function.name !== call.function.name
        ) {
          return false;
        }
        try {
          return isDeepStrictEqual(
            args,
            JSON.parse(previous.function.arguments),
          );
        } catch {
          return false;
        }
      });
      if (repeated) {
        step.errorCode = "duplicate_call";
        step.completedAt = new Date().toISOString();
        result = JSON.stringify({
          isError: true,
          text: "This call was already requested. No new operation was executed. Check the previous result and verify the current state with a read before continuing. Do not retry the same write.",
        });
        return JSON.stringify({ call, result, step, responseState });
      }
      if (!round.publicSearchInput) {
        step.parameters = publicMcpParameters(args);
      }
      const response = await round.session.call(call.function.name, args);
      let publicData: unknown = response.structuredContent;
      if (publicData === undefined) {
        try {
          publicData = JSON.parse(response.text);
        } catch {
          publicData = undefined;
        }
      }
      const envelope = z
        .object({ ok: z.boolean(), data: z.unknown().optional() })
        .safeParse(publicData).data;
      const failed = response.isError || envelope?.ok === false;
      step.status = failed ? "failed" : "succeeded";
      if (failed) step.errorCode = "tool_error";
      // sdk-call multiplexes reads and writes. Trust only the first-party
      // envelope for this exact method, never fields in a returned record.
      if (
        target.serverId === "singlepagestartup" &&
        target.name === "sdk-call" &&
        typeof args.method === "string"
      ) {
        const sdk = z
          .object({
            ok: z.boolean(),
            type: z.literal("sdk-call"),
            meta: z
              .object({
                method: z.literal(args.method),
                readOnly: z.literal(true),
              })
              .optional(),
            status: z.number().optional(),
          })
          .safeParse(publicData).data;
        readOnly = sdk?.meta?.readOnly === true;
        if (failed && sdk?.status === 409) step.errorCode = "tool_conflict";
      }
      if (!failed) {
        const data = envelope?.data ?? publicData;
        const count =
          target.serverId === "singlepagestartup" &&
          (target.name === "model-record-count" ||
            target.name === "relation-record-count") &&
          typeof data === "number" &&
          Number.isSafeInteger(data) &&
          data >= 0;
        step.resultSummary = publicMcpResult(count ? { count: data } : data);
        step.schemaFields = publicMcpSchemaFields(
          target.serverId,
          target.name,
          envelope?.data ?? publicData,
        );
      }
      result = JSON.stringify({
        isError: failed,
        text: response.text,
        structuredContent: response.structuredContent,
      });
      step.resultBytes = Buffer.byteLength(result);
    } catch (error) {
      const tooLarge = error instanceof McpToolResultTooLarge;
      let searchError: ExaMcpError | undefined;
      if (error instanceof ExaMcpError) {
        searchError = error;
      } else if (
        round.publicSearchInput &&
        (error instanceof SyntaxError || error instanceof z.ZodError)
      ) {
        searchError = new ExaMcpError("tool_invalid_arguments");
      }
      step.errorCode =
        searchError?.code ??
        (tooLarge ? "result_too_large" : "tool_unavailable");
      result = JSON.stringify({
        isError: true,
        text:
          searchError?.message ??
          (tooLarge
            ? "The tool result was too large. For a read, request a smaller page or narrower filters."
            : "Tool call failed or is no longer authorized. Do not claim it succeeded."),
      });
    }
    step.completedAt = new Date().toISOString();
    if (round.publicSearchInput) {
      return JSON.stringify({
        call: { ...call, function: { ...call.function, arguments: "{}" } },
        result,
        step,
      });
    }
    return JSON.stringify({
      call,
      result,
      step,
      responseState,
      ...(readOnly && { readOnly }),
    });
  }
}
