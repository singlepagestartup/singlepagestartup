import { randomUUID } from "node:crypto";
import { KNOWLEDGE_TIMESTAMPED_TRANSCRIPTION_MODEL } from "@sps/knowledge/backend/app/api/src/lib/configuration";

import Decimal from "decimal.js";
import {
  ProviderRejected,
  TRANSCRIPTION_USD_PER_MINUTE,
  providerModelReasoning,
  supportsImageWork,
  supportsNestedWork,
} from "@sps/shared-third-parties";
import {
  stageWorkModelSelection,
  type IFunnelStage,
} from "@sps/crm/models/funnel/sdk/model";
import { isStoreEmployeeTraining } from "@sps/crm/models/task/sdk/model";
import { isStoreTest } from "@sps/rbac/models/subject/sdk/model/src/lib/customer-work";
import {
  KNOWLEDGE_OPEN_AI_EMBEDDING_MODEL,
  isOpenAIWorkModelAvailable,
  OPEN_AI_IMAGE_WORK_RATES,
  OPEN_AI_STAGE_DECISION_MODEL,
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_SOL,
  OPEN_AI_WORK_MODELS,
  OPEN_AI_WORK_TEXT_MODELS,
  providerModelDisplayName,
  openAIStageTextModel,
  workContextLimits,
  OPEN_AI_STAGE_TEXT_REASONING,
  providerModelFavoriteId,
} from "@sps/shared-utils";
import { WorkRate } from "../../startup/billing/work-rate";
import type { SubjectServiceDependencies } from "../index";
import { type ICustomerWorkFunding } from "../ecommerce/customer-work/utils";
import type { IOfferWorkTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  connectProviderInput,
  rotateProviderInput,
  revokeProviderInput,
  reconcileProviderInput,
  fundProviderInput,
  providerModelBindings,
  providerType,
  type IProviderConnectInput,
  type IProviderRotateInput,
  type IProviderRevokeInput,
  type IProviderReconcileInput,
  type IProviderFundInput,
  type IProviderSettings,
  type IProviderAssociationSettings,
  type IProviderCapability,
  type IProviderChatModelOption,
  type IProviderChatModelsResult,
  type IProviderType,
  type IProviderModelSelection,
  type IProviderTerms,
  type IProviderModelBinding,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

const providerAgentGrantVariants = ["assistant", "crm-agent"];

interface IPinnedCredential {
  connectionId: string;
  identityId: string;
  version: string;
  provider: IProviderType;
}

interface IWorkProviderScope {
  storeFundingCurrencyId?: string;
  actualCost?: true;
  payer: ICustomerWorkFunding["payer"];
  preferredOwnerId?: string;
  customerPricing?: ICustomerPricing;
  stage?: Pick<IFunnelStage, "output" | "provider" | "decisionModelId">;
}

type ICustomerPricing =
  | { currencyId: string; multiplier: string; workTariff?: never }
  | {
      currencyId: string;
      multiplier?: never;
      workTariff: IOfferWorkTariff;
    };

type TServerWorkFundingTerms = Partial<
  Pick<IProviderTerms, "workMultiplier" | "settlementCurrency" | "workTariff">
>;

interface IWorkModelSelection extends Partial<IProviderModelSelection> {
  provider?: IProviderType;
}

const textRates = OPEN_AI_WORK_TEXT_MODELS.flatMap(
  ({
    modelIds,
    inputUsdPerMillion,
    outputUsdPerMillion,
    cachedInputUsdPerMillion,
    cacheWriteUsdPerMillion,
  }) =>
    modelIds.map((model) => ({
      model,
      inputUsdPerMillion,
      outputUsdPerMillion,
      cachedInputUsdPerMillion,
      cacheWriteUsdPerMillion,
    })),
);
const auxiliaryTextRates = textRates.filter(
  ({ model }) => model === "gpt-4.1-mini",
);
const preferredDecisionModels = [
  "gpt-4.1-mini",
  OPEN_AI_STAGE_TEXT_SOL.modelId,
  OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
  "gpt-5.4-mini-2026-03-17",
];
const decisionRates = [
  ...preferredDecisionModels.flatMap((id) =>
    textRates.filter(({ model }) => model === id),
  ),
  ...textRates.filter(
    ({ model }) =>
      model !== OPEN_AI_STAGE_DECISION_MODEL &&
      !preferredDecisionModels.includes(model),
  ),
];
// Standard /v1/decisions pricing with the default 30-minute cache.
// https://developers.openai.com/api/docs/guides/decisions#pricing-and-availability
const lunaDecision = {
  model: OPEN_AI_STAGE_DECISION_MODEL,
  inputUsdPerMillion: "0.10",
  cachedInputUsdPerMillion: "0.01",
  cacheWriteUsdPerMillion: "0.125",
  outputUsdPerMillion: "0",
};
const serverTerms: IProviderTerms = {
  maxInputTokens: 50_000,
  maxOutputTokens: 2048,
  maxCostUsd: "0.75",
  inputUsdPerMillion: "0",
  outputUsdPerMillion: "0",
  workMultiplier: "1",
  version: "2026-11-openai-store-work",
};
const serverModels = {
  text: textRates,
  decision: [lunaDecision, ...decisionRates],
  compression: auxiliaryTextRates,
  vision: auxiliaryTextRates,
  image: OPEN_AI_WORK_MODELS.image.map((model) => ({
    model,
    maxOutputTokens: 16_384,
    inputUsdPerMillion: OPEN_AI_IMAGE_WORK_RATES.imageInputUsdPerMillion,
    outputUsdPerMillion: OPEN_AI_IMAGE_WORK_RATES.imageOutputUsdPerMillion,
  })),
  embedding: [
    { model: KNOWLEDGE_OPEN_AI_EMBEDDING_MODEL, inputUsdPerMillion: "0.13" },
  ],
  transcription: [
    {
      model: "gpt-transcribe",
      audioUsdPerMinute: TRANSCRIPTION_USD_PER_MINUTE,
    },
    { model: KNOWLEDGE_TIMESTAMPED_TRANSCRIPTION_MODEL },
  ],
} satisfies Record<
  IProviderCapability,
  ({ model: string } & Partial<IProviderTerms>)[]
>;

export class AgentCredentialUnavailable extends Error {
  constructor() {
    super(
      "Permission error. Configure an active provider API key for this agent",
    );
  }
}

export interface IProviderConnectionOperations {
  associations(
    actorId: string,
    storeId: string | undefined,
    subjectId?: string,
  ): Promise<IProviderAssociationSettings>;
  list(
    actorId: string,
    storeId: string,
    before?: string,
  ): Promise<IProviderSettings>;
}

export class ProviderConnections {
  constructor(
    private readonly subject: SubjectServiceDependencies<
      "isAdmin" | "findById" | "workLedger" | "storeEmployees" | "customerWork"
    >,
  ) {}

  private async isOwner(actorId: string, storeId: string) {
    const owners =
      await this.subject.module.subjectsToEcommerceModuleStores.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: storeId,
              },
              { column: "subjectId", method: "eq", value: actorId },
              { column: "variant", method: "eq", value: "owner" },
            ],
          },
          limit: 1,
        },
      });
    return owners.some(
      (grant) =>
        grant.subjectId === actorId &&
        grant.ecommerceModuleStoreId === storeId &&
        grant.variant === "owner",
    );
  }

  async assertOwner(actorId: string, storeId: string) {
    if (!(await this.isOwner(actorId, storeId))) {
      throw new Error("Permission error. Store ownership required");
    }
  }

  async chatModels(
    customerId: string,
    profileId: string,
    chatId: string,
    threadId?: string,
  ): Promise<IProviderChatModelsResult> {
    const social = this.subject.modules.social;
    const [owned, member] = await Promise.all([
      this.subject.module.subjectsToSocialModuleProfiles.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: customerId },
              {
                column: "socialModuleProfileId",
                method: "eq",
                value: profileId,
              },
            ],
          },
          limit: 1,
        },
      }),
      social.profilesToChats.find({
        params: {
          filters: {
            and: [
              { column: "profileId", method: "eq", value: profileId },
              { column: "chatId", method: "eq", value: chatId },
            ],
          },
          limit: 1,
        },
      }),
    ]);
    if (!owned.length || !member.length) {
      throw new Error("Forbidden error. Profile is outside this chat");
    }
    const threads = await social.chatsToThreads.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: chatId },
            ...(threadId
              ? [{ column: "threadId", method: "eq" as const, value: threadId }]
              : []),
          ],
        },
      },
    });
    if (threadId && !threads.length) {
      throw new Error("Forbidden error. Thread is outside this chat");
    }
    const models = new Map<
      string,
      Omit<
        IProviderChatModelOption,
        "reasoning" | "supportsReasoning" | "supportedParameters"
      > & {
        provider: IProviderType;
        kind: "text" | "image";
        storeText?: boolean;
      }
    >();
    const chat = await social.chat.findById({ id: chatId });
    const employeeChat =
      chat?.variant === "store-employee"
        ? await this.subject.storeEmployees.scopeForChat(
            customerId,
            chat,
            threadId,
          )
        : undefined;
    if (employeeChat && employeeChat.actorProfileId !== profileId) {
      throw new Error(
        "Forbidden error. Profile is outside this employee conversation",
      );
    }
    let fixedStageModel: IProviderModelSelection | undefined;
    for (const thread of threads) {
      const scope = employeeChat
        ? {
            storeId: employeeChat.storeId,
            assigneeId: employeeChat.subjectId,
            kind: "text" as const,
            fixedModel: undefined,
          }
        : await this.modelScopeForTask(customerId, thread.threadId);
      if (!scope) {
        continue;
      }
      if (scope.fixedModel) {
        if (threadId) {
          fixedStageModel = scope.fixedModel;
        }
        continue;
      }
      const { storeId, assigneeId } = scope;
      await this.assertStoreAgent(storeId, assigneeId);
      const connection = await this.connection(assigneeId);
      if (!connection?.active) continue;
      const kinds = employeeChat ? (["text", "image"] as const) : [scope.kind];
      for (const kind of kinds) {
        for (const rate of this.modelRates(connection, kind)) {
          const { model, terms } = rate;
          const provider = connection.provider;
          models.set(model + ":" + kind, {
            id: model,
            canonicalId: providerModelFavoriteId(model),
            name: providerModelDisplayName(model),
            description: provider === "openai" ? "OpenAI API" : "OpenRouter",
            contextLength:
              kind === "text"
                ? workContextLimits(
                    provider,
                    model,
                    terms.maxOutputTokens,
                    terms.maxInputTokens,
                  ).window
                : terms.maxInputTokens,
            maxInputTokens: terms.maxInputTokens,
            provider,
            kind,
            storeText:
              provider === "openai" && Boolean(openAIStageTextModel(model)),
            inputModalities: kind === "image" ? ["text", "image"] : ["text"],
            outputModalities: [kind],
          });
        }
      }
    }
    const options = await Promise.all(
      [...models.values()].map(
        async ({ provider, kind, storeText, ...model }) => {
          let reasoning: IProviderChatModelOption["reasoning"] = null;
          if (kind === "text") {
            reasoning = await providerModelReasoning(provider, model.id);
            if (reasoning && storeText) {
              reasoning = {
                ...reasoning,
                defaultEffort:
                  openAIStageTextModel(model.id)?.reasoning ??
                  reasoning.defaultEffort,
                supportedEfforts: [...OPEN_AI_STAGE_TEXT_REASONING],
              };
            }
          }
          const supportedParameters: string[] = [];
          if (reasoning) {
            supportedParameters.push(
              provider === "openai" ? "reasoning_effort" : "reasoning",
            );
          }
          return {
            ...model,
            supportedParameters,
            supportsReasoning: Boolean(reasoning),
            reasoning,
          };
        },
      ),
    );
    const groups = (["text", "image"] as const).map((kind) => ({
      id: kind,
      title: kind === "text" ? "Text" : "Image",
      models: options.filter((model) => model.outputModalities.includes(kind)),
    }));
    return {
      ...(fixedStageModel && {
        stageModelFixed: true,
        stageModelId: fixedStageModel.modelId,
        stageModelReasoning: fixedStageModel.reasoning,
      }),
      auto: {
        id: "auto",
        name: "Auto",
        description: "Use the default model for this stage.",
      },
      groups: groups.filter((group) => group.models.length),
    };
  }

  private async modelScopeForTask(customerId: string, threadId: string) {
    const social = this.subject.modules.social;
    const link = await social.threadsToCrmModuleTasks.forThread(threadId);
    if (!link) {
      return;
    }
    const task = await this.subject.modules.crm.task.findById({
      id: link.crmModuleTaskId,
    });
    if (
      !task ||
      task.customerId !== customerId ||
      task.status !== "active" ||
      task.assigneeKind !== "ai" ||
      !task.assigneeId
    ) {
      return;
    }
    const funnel = await this.subject.modules.crm.task.getFunnel({
      storeId: task.storeId,
      taskId: task.id,
    });
    const stage = funnel.definition.stages.find(
      ({ id }) => id === task.stageId,
    );
    if (!stage) {
      return;
    }
    const funding = await this.subject.customerWork.workFunding(
      task,
      funnel.definition,
      stage,
    );
    if (!funding) {
      return;
    }
    const kind: "image" | "text" = stage.output === "image" ? "image" : "text";
    const customerPays =
      funding.payer === "customer" &&
      funding.multiplier === undefined &&
      !funding.workTariff;
    const configured = stage.provider;
    const fixedModel =
      kind === "text" && !customerPays && !configured?.reasoning
        ? (openAIStageTextModel(configured?.modelId) ?? configured)
        : configured;
    return {
      storeId: task.storeId,
      assigneeId: task.assigneeId,
      kind,
      fixedModel,
    };
  }

  private async connection(
    subjectId: string,
    view: "metadata" | "settings" | "dispatch" = "metadata",
  ) {
    const row =
      await this.subject.module.subjectsToIdentities.providerConnection(
        subjectId,
      );
    if (!row || row.subjectId !== subjectId) return;
    const identity = await this.subject.module.identity.outboundProvider(
      row.identityId,
      view === "settings" && !row.active ? "metadata" : view,
    );
    if (!identity && view === "dispatch") {
      return undefined;
    }
    const provider = providerType.safeParse(identity?.provider);
    if (!provider.success)
      throw new Error("Configuration error. Invalid agent provider Identity");
    return {
      id: row.id,
      identityId: row.identityId,
      subjectId: row.subjectId,
      version: row.version,
      active: row.active,
      label: row.label,
      externalAccount: row.externalAccount,
      provider: provider.data,
      ...(view === "settings" &&
        row.active &&
        identity?.maskedKey && { maskedKey: identity.maskedKey }),
      models: providerModelBindings.parse(row.models ?? []),
    };
  }

  // The key belongs to the Subject across all stores. A customer assistant
  // can work in a store without transferring control of its credentials.
  protected async managesCredential(storeId: string, subjectId: string) {
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subjectId },
              {
                column: "variant",
                method: "inArray",
                value: providerAgentGrantVariants,
              },
            ],
          },
        },
      });
    return (
      grants.length > 0 &&
      grants.every(
        (link) =>
          link.subjectId === subjectId &&
          link.ecommerceModuleStoreId === storeId &&
          link.variant === "crm-agent",
      )
    );
  }

  async assertManageAgent(
    actorId: string,
    storeId: string | undefined,
    subjectId: string,
  ) {
    if (storeId) {
      await this.assertOwner(actorId, storeId);
      await this.assertStoreAgent(storeId, subjectId);
      if (!(await this.managesCredential(storeId, subjectId))) {
        throw new Error("Permission error. Select a dedicated store agent");
      }
      return;
    }
    if (!(await this.subject.isAdmin(actorId))) {
      throw new Error("Permission error. Administrator access required");
    }
    if ((await this.subject.findById({ id: subjectId }))?.variant !== "agent") {
      throw new Error("Validation error. Select an agent Subject");
    }
  }

  async associations(
    actorId: string,
    storeId: string | undefined,
    subjectId?: string,
  ) {
    if (subjectId) {
      await this.assertManageAgent(actorId, storeId, subjectId);
      const conn = await this.connection(subjectId, "settings");
      return { connections: conn ? [conn] : [] };
    }
    if (!storeId) throw new Error("Validation error. Select an agent Subject");
    await this.assertOwner(actorId, storeId);
    const assistants = await this.storeAgents(storeId);
    return this.agentConnections(storeId, assistants);
  }

  private async agentConnections(storeId: string, agents: { id: string }[]) {
    const rows = await Promise.all(
      agents.map(async ({ id }) => {
        if (await this.managesCredential(storeId, id))
          return this.connection(id);
        return undefined;
      }),
    );
    return { connections: rows.filter((row) => row !== undefined) };
  }

  private async storeAgents(storeId: string) {
    const links =
      await this.subject.module.subjectsToEcommerceModuleStores.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: storeId,
              },
              {
                column: "variant",
                method: "inArray",
                value: providerAgentGrantVariants,
              },
            ],
          },
          limit: 100,
        },
      });
    const agentIds = new Set(links.map(({ subjectId }) => subjectId));
    const employees = this.subject.storeEmployees;
    const agents = await Promise.all(
      [...agentIds].map(async (id) => {
        const agent = await this.subject.findById({ id });
        if (agent?.variant !== "agent") {
          return undefined;
        }
        const profile = await employees.agentProfile(id);
        const name = profile ? employees.name(profile).trim() : "";
        return { id: agent.id, label: name || agent.slug };
      }),
    );
    return agents.filter((agent) => agent !== undefined);
  }

  async list(actorId: string, storeId: string, before?: string) {
    await this.assertOwner(actorId, storeId);
    const assistants = await this.storeAgents(storeId);
    const [associations, history] = await Promise.all([
      this.agentConnections(storeId, assistants),
      this.subject.module.subjectsToBillingModuleTransactions.history(
        storeId,
        before,
      ),
    ]);
    return {
      ...associations,
      assistants,
      operations: history.items,
      nextCursor: history.nextCursor,
    };
  }

  private async lockStore(actorId: string, storeId: string, agentId?: string) {
    const members = this.subject.module.subjectsToEcommerceModuleStores;
    for (const id of [
      ...new Set([actorId, ...(agentId ? [agentId] : [])]),
    ].sort()) {
      await members.lockMemberships(id, [storeId]);
    }
    await this.assertOwner(actorId, storeId);
  }

  private async audit(
    actorId: string,
    subjectId: string,
    storeId: string | undefined,
    operation: "connect" | "rotate" | "revoke" | "fund" | "reconcile",
    connectionId: string | undefined,
    apply: () => Promise<{ id: string } | undefined | null>,
  ) {
    return this.subject.module.subjectsToIdentities.withProviderSubjectLock(
      subjectId,
      async () => {
        if (storeId) await this.lockStore(actorId, storeId, subjectId);
        const result = await apply();
        if (!result) throw new Error("Not found. Provider connection");
        // Persist only the fact and participants. Never copy the request into Actions.
        const action = await this.subject.module.action.create({
          data: {
            variant: "provider-connection",
            payload: {
              operation,
              ...(storeId && { storeId }),
              subjectId,
              actorId,
              recordId: result.id,
              connectionId: connectionId ?? result.id,
            },
          },
        });
        await this.subject.module.subjectsToActions.create({
          data: { subjectId: actorId, actionId: action.id },
        });
        return { id: result.id };
      },
    );
  }

  async connect(actorId: string, input: IProviderConnectInput) {
    const command = connectProviderInput.parse(input);
    return this.audit(
      actorId,
      command.subjectId,
      command.storeId,
      "connect",
      undefined,
      async () => {
        const service = this.subject.module.subjectsToIdentities;
        await this.assertManageAgent(
          actorId,
          command.storeId,
          command.subjectId,
        );
        const conn = await this.connection(command.subjectId);
        if (conn?.active)
          throw new Error(
            "Conflict error. This agent already has an active provider key",
          );
        const identity = await this.subject.module.identity.createOutbound(
          command.provider,
          command.secret,
        );
        return service.createProviderConnection({
          subjectId: command.subjectId,
          identityId: identity.id,
          label: command.label,
          externalAccount: command.externalAccount,
          version: randomUUID(),
          models: command.models,
        });
      },
    );
  }

  async requireConnection(subjectId: string, connectionId: string) {
    const conn = await this.connection(subjectId);
    if (!conn?.active || conn.id !== connectionId)
      throw new Error("Conflict error. Agent provider connection changed");
    return conn;
  }

  protected async current(actorId: string, command: IProviderRevokeInput) {
    await this.assertManageAgent(actorId, command.storeId, command.subjectId);
    const conn = await this.requireConnection(
      command.subjectId,
      command.connectionId,
    );
    if (conn.version !== command.expectedVersion)
      throw new Error("Conflict error. Agent provider connection changed");
    return conn;
  }

  async rotate(actorId: string, input: IProviderRotateInput) {
    const command = rotateProviderInput.parse(input);
    return this.audit(
      actorId,
      command.subjectId,
      command.storeId,
      "rotate",
      command.connectionId,
      async () => {
        const conn = await this.current(actorId, command);
        const provider = command.provider ?? conn.provider;
        // A provider switch must not carry the previous provider's models or rates.
        const models =
          command.models ?? (provider === conn.provider ? conn.models : []);
        if (provider === "openrouter" && !models.length) {
          throw new Error(
            "Validation error. Configure an OpenRouter model and its rates",
          );
        }
        await this.subject.module.identity.replaceOutboundCredential(
          conn.identityId,
          command.secret,
          provider,
        );
        return this.subject.module.subjectsToIdentities.updateProviderConnection(
          command.subjectId,
          conn.id,
          {
            active: true,
            version: randomUUID(),
            label: command.label ?? conn.label,
            externalAccount: command.externalAccount ?? conn.externalAccount,
            models,
          },
        );
      },
    );
  }

  async revoke(actorId: string, input: IProviderRevokeInput) {
    const command = revokeProviderInput.parse(input);
    return this.audit(
      actorId,
      command.subjectId,
      command.storeId,
      "revoke",
      command.connectionId,
      async () => {
        const conn = await this.current(actorId, command);
        await this.subject.module.identity.replaceOutboundCredential(
          conn.identityId,
          null,
        );
        return this.subject.module.subjectsToIdentities.updateProviderConnection(
          command.subjectId,
          conn.id,
          { active: false, version: randomUUID() },
        );
      },
    );
  }

  async reservationAgent(
    actorId: string,
    input: {
      storeId: string;
      executionId: string;
      connectionId: string;
      taskId?: string;
    },
  ) {
    await this.assertOwner(actorId, input.storeId);
    const [conn, receipt] = await Promise.all([
      this.subject.module.subjectsToIdentities.historicalProviderConnection(
        input.connectionId,
      ),
      this.subject.workLedger.reservationForExecution(
        input.storeId,
        input.executionId,
      ),
    ]);
    if (
      !conn ||
      receipt.providerWork?.connectionId !== conn.id ||
      (receipt.workFunding?.provider?.subjectId &&
        receipt.workFunding.provider.subjectId !== conn.subjectId) ||
      (input.taskId && receipt.taskId !== input.taskId)
    )
      throw new Error("Not found. Provider reservation");
    return conn;
  }

  async reconcile(actorId: string, input: IProviderReconcileInput) {
    const command = reconcileProviderInput.parse(input);
    const source = await this.reservationAgent(actorId, command);
    return this.audit(
      actorId,
      source.subjectId,
      command.storeId,
      "reconcile",
      source.id,
      async () => {
        const conn = await this.reservationAgent(actorId, command);
        if (conn.subjectId !== source.subjectId)
          throw new Error("Not found. Provider reservation");
        return this.subject.workLedger.changeProviderWork(
          command.storeId,
          command.executionId,
          (record) => {
            if (!record || record.connectionId !== conn.id) {
              throw new Error("Not found. Provider reservation");
            }
            if (!["unknown", "dispatching"].includes(record.state)) {
              throw new Error(
                "Conflict error. This execution cannot be reconciled",
              );
            }
            if (
              command.resolution &&
              (record.state !== "unknown" || record.resolution)
            ) {
              throw new Error(
                "Conflict error. An external statement requires an unresolved execution",
              );
            }
            return {
              ...record,
              reconcileRequested: true,
              resolution: command.resolution
                ? {
                    ...command.resolution,
                    actorId,
                    recordedAt: new Date().toISOString(),
                  }
                : record.resolution,
            };
          },
        );
      },
    );
  }

  async fund(actorId: string, input: IProviderFundInput) {
    const command = fundProviderInput.parse(input);
    const source = await this.reservationAgent(actorId, command);
    return this.audit(
      actorId,
      source.subjectId,
      command.storeId,
      "fund",
      source.id,
      async () => {
        const conn = await this.reservationAgent(actorId, command);
        if (conn.subjectId !== source.subjectId)
          throw new Error("Not found. Provider reservation");
        const original = await this.subject.workLedger.reservationForExecution(
          command.storeId,
          command.executionId,
        );
        if (
          original.providerWork?.connectionId !== conn.id ||
          original.taskId !== command.taskId ||
          original.currencyId !== command.currencyId
        ) {
          throw new Error("Not found. Provider reservation");
        }
        if (
          original.providerWork.providerSettlement === "external" ||
          (original.workFunding?.provider?.subjectId &&
            original.workFunding.provider.subjectId !== conn.subjectId)
        ) {
          throw new Error(
            "Conflict error. The technical provider account does not receive this agent payment",
          );
        }
        return this.subject.workLedger.advanceForExecution(
          {
            storeId: command.storeId,
            taskId: command.taskId,
            senderId: actorId,
            recipientId: conn.subjectId,
            currencyId: command.currencyId,
            actorId,
            operationKey: command.operationKey,
            purpose: "provider-advance",
            amount: command.amount,
          },
          command.executionId,
        );
      },
    );
  }

  async suspend(subjectId: string, connectionId: string, version: string) {
    const service = this.subject.module.subjectsToIdentities;
    await service.withProviderSubjectLock(subjectId, async () => {
      const current = await service.providerConnection(subjectId);
      if (
        current?.active &&
        current.id === connectionId &&
        current.version === version
      ) {
        await this.subject.module.identity.replaceOutboundCredential(
          current.identityId,
          null,
        );
        await service.updateProviderConnection(subjectId, connectionId, {
          active: false,
          version: randomUUID(),
        });
      }
    });
  }

  async assertStoreAgent(
    storeId: string,
    subjectId: string,
    variants = providerAgentGrantVariants,
  ) {
    const allowed =
      await this.subject.module.subjectsToEcommerceModuleStores.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subjectId },
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: storeId,
              },
              {
                column: "variant",
                method: "inArray",
                value: variants,
              },
            ],
          },
          limit: 1,
        },
      });
    const assistant = await this.subject.findById({ id: subjectId });
    if (!allowed.length || assistant?.variant !== "agent") {
      throw new Error(
        "Permission error. Assistant does not belong to the store",
      );
    }
  }

  private modelRates(
    connection: { provider: IProviderType; models: IProviderModelBinding[] },
    capability: IProviderCapability,
    transcriptionFormat?: "segment-timestamps",
  ): { model: string; terms: IProviderTerms }[] {
    const configured = connection.models.filter(
      (rate) => rate.capability === capability,
    );
    const rates =
      configured.length || connection.provider !== "openai"
        ? configured
        : serverModels[capability].map(({ model, ...prices }) => ({
            model,
            terms: { ...serverTerms, ...prices },
          }));
    return rates
      .filter(({ model }) => {
        if (
          connection.provider === "openai" &&
          !isOpenAIWorkModelAvailable(model)
        ) {
          return false;
        }
        if (
          capability === "transcription" &&
          transcriptionFormat === "segment-timestamps"
        ) {
          const prefix = connection.provider === "openrouter" ? "openai/" : "";
          return model === prefix + KNOWLEDGE_TIMESTAMPED_TRANSCRIPTION_MODEL;
        }
        if (capability === "image")
          return supportsImageWork(connection.provider, model);
        if (capability === "text") return true;
        return supportsNestedWork(connection.provider, model, capability);
      })
      .map(({ model, terms }) => {
        if (capability !== "text") return { model, terms };
        const limits = workContextLimits(
          connection.provider,
          model,
          terms.maxOutputTokens,
          configured.length ? terms.maxInputTokens : undefined,
        );
        return { model, terms: { ...terms, maxInputTokens: limits.input } };
      });
  }

  async stageModels(
    storeId: string,
    subjectId: string,
    capability: "text" | "image" | "decision",
  ) {
    await this.assertStoreAgent(storeId, subjectId);
    const conn = await this.connection(subjectId);
    return conn?.active
      ? this.modelRates(conn, capability).map(({ model }) => model)
      : [];
  }

  async activeAgentConnection(storeId: string, subjectId: string) {
    await this.assertStoreAgent(storeId, subjectId);
    const conn = await this.connection(subjectId, "dispatch");
    if (!conn?.active) throw new AgentCredentialUnavailable();
    return conn;
  }

  async resolve(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
    selection?: IWorkModelSelection,
    purpose?: "knowledge-material",
  ) {
    const conn = await this.activeAgentConnection(storeId, subjectId);
    if (selection?.provider && selection.provider !== conn.provider) {
      if (purpose === "knowledge-material") {
        throw new Error(
          "Conflict error. The agent provider changed during Knowledge file analysis",
        );
      }
      throw new Error(
        "Validation error. The selected provider is unavailable for this stage",
      );
    }
    const transcriptionFormat =
      purpose === "knowledge-material" && capability === "transcription"
        ? "segment-timestamps"
        : undefined;
    const rates = this.modelRates(conn, capability, transcriptionFormat);
    const modelId = selection?.modelId;
    const rate =
      modelId && modelId !== "auto"
        ? rates.find(({ model }) => model === modelId)
        : rates[0];
    if (!rate && transcriptionFormat === "segment-timestamps") {
      throw new Error(
        "Validation error. Knowledge audio requires an agent transcription model with segment timestamps (Whisper-1)",
      );
    }
    if (!rate && purpose === "knowledge-material") {
      throw new Error(
        `Validation error. The agent has no ${capability} model for Knowledge files`,
      );
    }
    if (!rate) {
      throw new Error(
        "Validation error. The selected model is unavailable for this stage",
      );
    }
    const stageModel =
      capability === "text" && conn.provider === "openai"
        ? openAIStageTextModel(rate.model)
        : undefined;
    const reasoning = selection?.reasoning;
    if (reasoning) {
      const options =
        modelId && modelId !== "auto" && capability === "text"
          ? await providerModelReasoning(conn.provider, rate.model)
          : undefined;
      if (
        !options?.supportedEfforts.includes(reasoning) ||
        (stageModel &&
          !OPEN_AI_STAGE_TEXT_REASONING.some((effort) => effort === reasoning))
      ) {
        throw new Error(
          "Validation error. The selected reasoning effort is unavailable for this model",
        );
      }
    }
    return {
      usesDefaultRate: !conn.models.some(
        (entry) => entry.capability === capability,
      ),
      connectionId: conn.id,
      identityId: conn.identityId,
      version: conn.version,
      executorId: subjectId,
      provider: conn.provider,
      externalAccount: conn.externalAccount,
      ...rate,
      reasoning: reasoning ?? stageModel?.reasoning,
    };
  }

  async resolveWork(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
    scope: IWorkProviderScope,
    selection?: IWorkModelSelection,
  ) {
    const configured =
      scope.stage && stageWorkModelSelection(scope.stage, capability);
    if (
      configured &&
      selection?.modelId &&
      selection.modelId !== "auto" &&
      selection.modelId !== configured.modelId
    ) {
      throw new Error(
        "Validation error. The selected model is unavailable for this stage",
      );
    }
    if (
      configured?.provider &&
      selection?.provider &&
      configured.provider !== selection.provider
    ) {
      throw new Error(
        "Validation error. The selected provider is unavailable for this stage",
      );
    }
    const chosen = configured ?? selection;
    const connection = await this.resolve(
      storeId,
      subjectId,
      capability,
      chosen,
    );
    const funding = await this.serverWorkFundingTerms(scope.customerPricing);
    if (scope.storeFundingCurrencyId) {
      await this.assertUsdStoreFunding(scope.storeFundingCurrencyId);
    }
    let ownerId = scope.preferredOwnerId;
    if (ownerId) {
      await this.assertOwner(ownerId, storeId);
    } else {
      const owners =
        await this.subject.module.subjectsToEcommerceModuleStores.find({
          params: {
            filters: {
              and: [
                {
                  column: "ecommerceModuleStoreId",
                  method: "eq",
                  value: storeId,
                },
                { column: "variant", method: "eq", value: "owner" },
              ],
            },
            limit: 2,
          },
        });
      if (owners.length !== 1) {
        throw new Error(
          "Permission error. Select the store owner who pays for this stage",
        );
      }
      ownerId = owners[0].subjectId;
    }
    const terms: IProviderTerms = {
      ...connection.terms,
      ...funding,
      ...(scope.storeFundingCurrencyId && {
        settlementCurrency: "usd" as const,
      }),
    };
    if (scope.actualCost && terms.settlementCurrency === "usd") {
      delete terms.maxCostUsd;
      terms.settlementPolicy = "actual-usd";
    }
    return {
      mode: "identity" as const,
      ...connection,
      ownerId,
      terms,
    };
  }

  private async assertUsdStoreFunding(currencyId: string | undefined) {
    const currency = currencyId
      ? await this.subject.modules.billing.currency.findById({ id: currencyId })
      : undefined;
    if (currency?.slug !== "usd") {
      throw new Error(
        "Configuration error. The store work agreement has no settlement rate",
      );
    }
  }

  async serverWorkFundingTerms(
    customerPricing?: ICustomerPricing,
  ): Promise<TServerWorkFundingTerms> {
    if (!customerPricing) {
      return {};
    }
    const {
      currencyId,
      multiplier: workMultiplier,
      workTariff,
    } = customerPricing;
    if (!workTariff && !new Decimal(workMultiplier ?? "0").gt(0)) {
      return { workMultiplier };
    }
    if (workTariff?.settlementCurrency !== "usd") {
      const currency = await this.subject.modules.billing.currency.findById({
        id: currencyId,
      });
      if (currency?.slug !== "usd") {
        throw new Error(
          "Configuration error. New metered work requires a USD wallet tariff",
        );
      }
    }
    const rate = { settlementCurrency: "usd" as const };
    if (workTariff) {
      const capturedTariff = JSON.stringify(workTariff);
      const terms = {
        ...serverTerms,
        ...rate,
        workTariff: capturedTariff,
      };
      if (
        !WorkRate.workCharge("0", terms).isZero() ||
        WorkRate.workCharge("1", terms).lte(0)
      ) {
        throw new Error(
          "Configuration error. The USD work tariff must be positive for a paid call",
        );
      }
      return { ...rate, workTariff: capturedTariff };
    }
    return { workMultiplier, ...rate };
  }

  async stageRates(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
    fundingTerms: TServerWorkFundingTerms,
    selection?: IWorkModelSelection,
  ) {
    await this.assertStoreAgent(storeId, subjectId);
    const conn = await this.connection(subjectId);
    if (!conn?.active) return [];
    if (selection?.provider && selection.provider !== conn.provider) return [];
    const rates = this.modelRates(conn, capability);
    const selected =
      selection?.modelId && selection.modelId !== "auto"
        ? rates.filter(({ model }) => model === selection.modelId)
        : capability === "text" || capability === "image"
          ? rates
          : rates.slice(0, 1);
    if (!selected.length)
      throw new Error("Configuration error. No agent rate for this stage");
    return selected.map(({ model, terms }) => ({
      ...terms,
      ...fundingTerms,
      provider: conn.provider,
      model,
      capability,
    }));
  }

  workScope(
    task: {
      customerId: string;
      openingKey?: string | null;
      orderId?: string | null;
      orderIds?: readonly string[];
      offerId?: string | null;
    },
    stage: Pick<IFunnelStage, "output" | "provider" | "decisionModelId">,
    funding: ICustomerWorkFunding,
    initiatingOwnerId?: string,
  ): IWorkProviderScope {
    const storeExercise =
      isStoreTest(task.openingKey) || isStoreEmployeeTraining(task.openingKey);
    let ownerId = initiatingOwnerId;
    if (storeExercise) {
      ownerId = task.customerId;
    }
    return {
      payer: funding.payer,
      preferredOwnerId: ownerId,
      actualCost: true,
      ...(funding.payer === "store-owner" && {
        storeFundingCurrencyId: funding.currencyId,
      }),
      ...(funding.workTariff && {
        customerPricing: {
          currencyId: funding.currencyId,
          workTariff: funding.workTariff,
        },
      }),
      stage,
    };
  }

  private withCredential<T>(
    storeId: string,
    subjectId: string,
    expected: IPinnedCredential,
    use: (secret: string) => T,
  ) {
    const links = this.subject.module.subjectsToIdentities;
    return links.withProviderSubjectLock(subjectId, async () => {
      await this.assertStoreAgent(storeId, subjectId);
      const current = await this.connection(subjectId);
      if (
        !current?.active ||
        current.id !== expected.connectionId ||
        current.identityId !== expected.identityId ||
        current.version !== expected.version ||
        current.provider !== expected.provider
      ) {
        throw new Error(
          "Conflict error. Agent provider credential changed before dispatch",
        );
      }
      const secret = await this.subject.module.identity.credentialForDispatch(
        current.identityId,
      );
      return use(secret);
    });
  }

  credential(storeId: string, subjectId: string, expected: IPinnedCredential) {
    return this.withCredential(
      storeId,
      subjectId,
      expected,
      (secret) => secret,
    );
  }

  async sendRequest(
    storeId: string,
    subjectId: string,
    expected: IPinnedCredential,
    start: (secret: string) => Promise<Response>,
  ) {
    const { response } = await this.startRequest(
      storeId,
      subjectId,
      expected,
      start,
    );
    return response;
  }

  async startRequest(
    storeId: string,
    subjectId: string,
    expected: IPinnedCredential,
    start: (secret: string) => Promise<Response>,
  ) {
    let started = false;
    try {
      return await this.withCredential(
        storeId,
        subjectId,
        expected,
        (secret) => {
          started = true;
          const response = start(secret);
          // Observe an early rejection while the transaction releases its lock.
          // Return the promise in an object so the lock covers only the fetch handoff.
          void response.catch(() => undefined);
          return { response };
        },
      );
    } catch (error) {
      if (!started)
        throw new ProviderRejected(
          "Agent provider request was not sent: pinned credential unavailable",
        );
      throw error;
    }
  }
}
