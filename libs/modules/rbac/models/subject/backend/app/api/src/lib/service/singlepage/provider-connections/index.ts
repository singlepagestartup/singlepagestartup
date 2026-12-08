import { randomUUID } from "node:crypto";
import { STORE_EMPLOYEE_CHAT_VARIANT } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import Decimal from "decimal.js";
import {
  OPEN_AI_IMAGE_WORK_MODEL,
  TRANSCRIPTION_USD_PER_MINUTE,
  providerModelReasoning,
  supportsImageWork,
} from "@sps/shared-third-parties";
import {
  stageWorkModelSelection,
  type IFunnelStage,
} from "@sps/crm/models/funnel/sdk/model";
import { isStoreEmployeeTraining } from "@sps/crm/models/task/sdk/model";
import { isStoreTest } from "@sps/rbac/models/subject/sdk/model/src/lib/customer-work";
import {
  KNOWLEDGE_OPEN_AI_EMBEDDING_MODEL,
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_SOL,
  providerModelDisplayName,
  openAIStageTextModel,
  OPEN_AI_STAGE_TEXT_REASONING,
  providerModelFavoriteId,
} from "@sps/shared-utils";
import { WorkRate } from "../billing/work-rate";
import { ProviderSecretStore } from "./secret-store";
import type { SubjectServiceDependencies } from "../index";
import {
  isStorefrontConsultation,
  type ICustomerWorkFunding,
} from "../ecommerce/customer-work/utils";
import type { IOfferWorkTariff } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  reservationConnectionCommand,
  providerTerms,
  providerType,
  type IReservationConnectionCommand,
  type IConnectionCommand,
  type IProviderSettings,
  type IProviderAssociationSettings,
  type IProviderCapability,
  type IProviderChatModelOption,
  type IProviderChatModelsResult,
  type IProviderType,
  type IProviderModelSelection,
  type IProviderTerms,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

const providerAgentGrantVariants = ["assistant", "crm-agent"];

interface IWorkProviderScope {
  storeFundingCurrencyId?: string;
  preferAssignedProvider?: true;
  actualCost?: true;
  payer: ICustomerWorkFunding["payer"];
  preferredOwnerId?: string;
  customerPricing?: ICustomerPricing;
  stage?: Pick<IFunnelStage, "output" | "provider">;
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

// OpenAI Standard pricing per million tokens within the server's 50k input cap.
// https://developers.openai.com/api/docs/models/gpt-6.2-astra
const astraText = {
  model: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
  inputUsdPerMillion: "8",
  cachedInputUsdPerMillion: "0.40",
  cacheWriteUsdPerMillion: "10",
  outputUsdPerMillion: "40",
};
// https://developers.openai.com/api/docs/models/gpt-6.2-sol
const solText = {
  model: OPEN_AI_STAGE_TEXT_SOL.modelId,
  inputUsdPerMillion: "2",
  cachedInputUsdPerMillion: "0.10",
  cacheWriteUsdPerMillion: "2.50",
  outputUsdPerMillion: "10",
};
const legacyText = {
  model: "gpt-5.4-mini-2026-03-17",
  inputUsdPerMillion: "0.75",
  cachedInputUsdPerMillion: "0.075",
  outputUsdPerMillion: "4.50",
};
const auxiliaryText = {
  model: "gpt-4.1-mini",
  inputUsdPerMillion: "0.40",
  cachedInputUsdPerMillion: "0.10",
  outputUsdPerMillion: "1.60",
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
  text: [astraText, solText, legacyText, auxiliaryText],
  decision: [auxiliaryText],
  compression: [auxiliaryText],
  vision: [auxiliaryText],
  image: [
    {
      model: OPEN_AI_IMAGE_WORK_MODEL,
      maxOutputTokens: 16_384,
      inputUsdPerMillion: "8",
      outputUsdPerMillion: "30",
    },
  ],
  embedding: [
    { model: KNOWLEDGE_OPEN_AI_EMBEDDING_MODEL, inputUsdPerMillion: "0.13" },
  ],
  transcription: [
    {
      model: "gpt-transcribe",
      audioUsdPerMinute: TRANSCRIPTION_USD_PER_MINUTE,
    },
  ],
} satisfies Record<
  IProviderCapability,
  ({ model: string } & Partial<IProviderTerms>)[]
>;

export class ServerWorkCredentialUnavailable extends Error {
  constructor() {
    super("Permission error. The server OpenAI work key is unavailable");
  }
}

function serverCredential() {
  const secret = process.env.OPEN_AI_API_KEY?.trim();
  if (!secret) {
    throw new ServerWorkCredentialUnavailable();
  }
  return secret;
}

export interface IProviderConnectionOperations {
  associations(
    actorId: string,
    storeId: string,
  ): Promise<IProviderAssociationSettings>;
  list(
    actorId: string,
    storeId: string,
    before?: string,
  ): Promise<IProviderSettings>;
  change(
    actorId: string,
    command: IReservationConnectionCommand | IConnectionCommand,
  ): Promise<{ id: string }>;
}

export class ProviderConnections {
  constructor(
    private readonly subject: SubjectServiceDependencies<
      | "repository"
      | "create"
      | "findById"
      | "workLedger"
      | "crmWorkspace"
      | "customerWork"
    >,
    private readonly vault = new ProviderSecretStore(),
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
    return Boolean(owners.length);
  }

  private async assertOwner(actorId: string, storeId: string) {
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
      chat?.variant === STORE_EMPLOYEE_CHAT_VARIANT
        ? await this.subject.crmWorkspace.employees.scopeForChat(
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
            customerPays: false,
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
      const { storeId, assigneeId, kind, customerPays } = scope;
      const bindings =
        customerPays ||
        ("preferAssignedProvider" in scope && scope.preferAssignedProvider)
          ? await this.availableBindings(storeId, assigneeId, kind)
          : [];
      if (!customerPays && !bindings.length) {
        if (!process.env.OPEN_AI_API_KEY?.trim()) {
          continue;
        }
        await this.assertStoreAgent(storeId, assigneeId);
        for (const model of serverModels[kind]) {
          const storeText =
            model.model === astraText.model || model.model === solText.model;
          models.set(`${model.model}:${kind}`, {
            id: model.model,
            canonicalId: providerModelFavoriteId(model.model),
            name: providerModelDisplayName(model.model),
            storeText,
            description: "OpenAI API",
            contextLength: serverTerms.maxInputTokens,
            provider: "openai",
            kind,
            inputModalities: kind === "image" ? ["text", "image"] : ["text"],
            outputModalities: [kind],
          });
        }
        continue;
      }
      for (const binding of bindings) {
        const connection = await this.activeConnection(storeId, binding);
        if (
          !connection ||
          !(await this.isOwner(connection.ownerId, storeId)) ||
          (kind === "image" &&
            !supportsImageWork(connection.provider, binding.model))
        ) {
          continue;
        }
        const key = binding.model + ":" + kind;
        if (!models.has(key)) {
          models.set(key, {
            id: binding.model,
            canonicalId: providerModelFavoriteId(binding.model),
            provider: connection.provider,
            kind,
            name: binding.model,
            description:
              connection.provider === "openai" ? "OpenAI API" : "OpenRouter",
            contextLength: connection.terms.maxInputTokens,
            inputModalities:
              kind === "image" && connection.provider === "openai"
                ? ["text", "image"]
                : ["text"],
            outputModalities: [kind],
          });
        }
        break;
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
    const link = await social.chatsToCrmModuleTasks.forThread(threadId);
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
      customerPays,
      preferAssignedProvider:
        !funnel.definition.maintenanceSourceId &&
        this.workScope(task, stage, funding).preferAssignedProvider,
      fixedModel,
    };
  }

  async associations(actorId: string, storeId: string) {
    await this.assertOwner(actorId, storeId);
    const { visible: connections, assignments } = await this.readAssociations(
      storeId,
      actorId,
    );
    return { connections, assignments };
  }

  private async readAssociations(storeId: string, ownerId?: string) {
    const linksService = this.subject.module.subjectsToIdentities;
    const [connections, assignments] = await Promise.all([
      linksService.providerConnections(
        storeId,
        ownerId ? { ownerId } : undefined,
      ),
      linksService.providerAssignments(storeId),
    ]);
    const visible = await Promise.all(
      connections.map(
        async ({
          id,
          identityId,
          subjectId,
          label,
          externalAccount,
          version,
          active,
        }) => {
          const identity =
            await this.subject.module.identity.outboundProvider(identityId);
          return {
            id,
            identityId,
            subjectId,
            label,
            externalAccount,
            version,
            active,
            provider: providerType.parse(identity?.provider),
          };
        },
      ),
    );
    const identityIds = new Set(
      connections.map(({ identityId }) => identityId),
    );
    return {
      connections,
      visible,
      assignments: ownerId
        ? assignments.filter(({ identityId }) => identityIds.has(identityId))
        : assignments,
    };
  }

  async list(actorId: string, storeId: string, before?: string) {
    await this.assertOwner(actorId, storeId);
    const { connections, visible, assignments } =
      await this.readAssociations(storeId);
    const { items: operations, nextCursor } =
      await this.subject.module.subjectsToBillingModuleTransactions.history(
        storeId,
        before,
      );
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
    const employees = this.subject.crmWorkspace.employees;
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
    const assistants = agents.filter((agent) => agent !== undefined);
    return {
      connections: visible,
      assignments,
      operations,
      assistants,
      executorSubjects: Array.from(
        new Map(
          connections
            .filter(({ ownerId }) => ownerId === actorId)
            .map(({ subjectId, label }) => [
              subjectId,
              { id: subjectId, label },
            ]),
        ).values(),
      ),
      nextCursor,
    };
  }

  private async connectionForOwner(
    actorId: string,
    storeId: string,
    connectionId: string,
  ) {
    const [connection] =
      await this.subject.module.subjectsToIdentities.providerConnections(
        storeId,
        { id: connectionId },
      );
    if (
      !connection ||
      connection.storeId !== storeId ||
      connection.ownerId !== actorId
    ) {
      throw new Error("Not found. Provider connection");
    }
    return connection;
  }

  async assertConnectionAccess(
    actorId: string,
    storeId: string,
    connectionId: string,
  ) {
    await this.assertOwner(actorId, storeId);
    await this.connectionForOwner(actorId, storeId, connectionId);
  }

  async change(actorId: string, input: IReservationConnectionCommand) {
    const command = reservationConnectionCommand.parse(input);
    return this.subject.module.subjectsToIdentities.withProviderStoreLock(
      command.storeId,
      async () => {
        const result = await this.apply(actorId, command);
        if (!result) throw new Error("Not found. Provider connection");
        // Persist only the fact and participants. Never copy the request into Actions.
        const action = await this.subject.module.action.create({
          data: {
            variant: "provider-connection",
            payload: {
              operation: command.operation,
              storeId: command.storeId,
              actorId,
              recordId: result.id,
              connectionId:
                "connectionId" in command ? command.connectionId : result.id,
            },
          },
        });
        await this.subject.module.subjectsToActions.create({
          data: { subjectId: actorId, actionId: action.id },
        });
        return result;
      },
    );
  }

  private async apply(actorId: string, command: IReservationConnectionCommand) {
    await this.assertOwner(actorId, command.storeId);
    const service = this.subject.module.subjectsToIdentities;
    if (command.operation === "connect") {
      let executorId = command.executorId;
      if (executorId) {
        const [existing] = await service.providerConnections(command.storeId, {
          ownerId: actorId,
          subjectId: executorId,
        });
        if (!existing) {
          throw new Error(
            "Permission error. Technical subject is outside this connection scope",
          );
        }
      } else {
        const executor = await this.subject.create({
          data: { variant: "provider-agent" },
        });
        executorId = executor.id;
      }
      const identity = await this.subject.module.identity.createOutbound(
        command.provider,
      );
      const version = randomUUID();
      await this.vault.put(
        { storeId: command.storeId, identityId: identity.id, version },
        command.secret,
      );
      return service.createProviderConnection({
        storeId: command.storeId,
        identityId: identity.id,
        subjectId: executorId,
        ownerId: actorId,
        label: command.label,
        externalAccount: command.externalAccount,
        version,
      });
    }
    const conn = await this.connectionForOwner(
      actorId,
      command.storeId,
      command.connectionId,
    );
    if (command.operation === "remove-assignment") {
      return service.removeProviderAssignment(
        conn.storeId,
        command.assignmentId,
        conn.identityId,
      );
    }
    if (command.operation === "reconcile") {
      return this.subject.workLedger.changeProviderWorkByReservationId(
        conn.storeId,
        command.reservationId,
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
    }
    if (command.operation === "fund") {
      if (!command.reservationId) {
        throw new Error(
          "Validation error. A provider advance requires a historical reservation",
        );
      }
      const original = await this.subject.workLedger.reservationById(
        conn.storeId,
        command.reservationId,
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
      return this.subject.workLedger.advanceByReservationId(
        {
          storeId: conn.storeId,
          taskId: command.taskId,
          senderId: actorId,
          recipientId: conn.subjectId,
          currencyId: command.currencyId,
          actorId,
          operationKey: command.operationKey,
          purpose: "provider-advance",
          amount: command.amount,
        },
        command.reservationId,
      );
    }
    if (
      command.operation === "assign" ||
      command.operation === "assign-default"
    ) {
      if (
        !conn.active ||
        command.model === "auto" ||
        (command.operation === "assign" &&
          command.assistantId === conn.subjectId) ||
        new Decimal(command.terms.workMultiplier).lt(1) ||
        new Decimal(command.terms.maxCostUsd).lte(0)
      ) {
        throw new Error(
          "Validation error. Active provider and funded terms required",
        );
      }
      const assistantId =
        command.operation === "assign" ? command.assistantId : null;
      if (assistantId) await this.assertStoreAgent(conn.storeId, assistantId);
      const data = {
        storeId: conn.storeId,
        subjectId: assistantId,
        executorId: conn.subjectId,
        identityId: conn.identityId,
        capability: command.capability,
        model: command.model,
        terms: command.terms,
      };
      const expectedAssignment = command.expectedAssignment;
      if (
        expectedAssignment &&
        expectedAssignment.identityId !== conn.identityId
      ) {
        throw new Error("Conflict error. Provider assignment changed");
      }
      const updated = await service.setProviderAssignment(
        data,
        expectedAssignment,
      );
      if (expectedAssignment && !updated) {
        throw new Error("Conflict error. Provider assignment changed");
      }
      return updated;
    }
    if (conn.version !== command.expectedVersion) {
      throw new Error("Conflict error. Provider connection changed");
    }
    if (command.operation === "revoke") {
      return service.updateProviderConnection(command.storeId, conn.id, {
        active: false,
      });
    }
    const version = randomUUID();
    await this.vault.put(
      { storeId: conn.storeId, identityId: conn.identityId, version },
      command.secret,
    );
    return service.updateProviderConnection(command.storeId, conn.id, {
      active: true,
      version,
    });
  }

  async suspend(storeId: string, connectionId: string, version: string) {
    const service = this.subject.module.subjectsToIdentities;
    await service.withProviderStoreLock(storeId, async () => {
      const [current] = await service.providerConnections(storeId, {
        id: connectionId,
      });
      if (current?.storeId === storeId && current.version === version) {
        await service.updateProviderConnection(storeId, connectionId, {
          active: false,
        });
      }
    });
  }

  private async assertStoreAgent(storeId: string, subjectId: string) {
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
                value: providerAgentGrantVariants,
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

  private assignments(
    storeId: string,
    subjectId: string | null,
    capability?: IProviderCapability,
  ) {
    return this.subject.module.subjectsToIdentities.providerAssignments(
      storeId,
      { subjectId, capability },
    );
  }

  private async binding(
    storeId: string,
    subjectId: string | null,
    capability: IProviderCapability,
  ) {
    return (await this.assignments(storeId, subjectId, capability))[0];
  }

  private async availableBindings(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
  ) {
    await this.assertStoreAgent(storeId, subjectId);
    const [personal, shared] = await Promise.all([
      this.binding(storeId, subjectId, capability),
      this.binding(storeId, null, capability),
    ]);
    return [personal, shared].filter(
      (binding): binding is NonNullable<typeof binding> => Boolean(binding),
    );
  }

  private async activeConnection(
    storeId: string,
    assigned: NonNullable<Awaited<ReturnType<ProviderConnections["binding"]>>>,
  ) {
    const [conn] =
      await this.subject.module.subjectsToIdentities.providerConnections(
        storeId,
        {
          identityId: assigned.identityId,
          subjectId: assigned.executorId,
          active: true,
        },
      );
    if (!conn) {
      return;
    }
    const identity = await this.subject.module.identity.outboundProvider(
      conn.identityId,
    );
    const provider = providerType.safeParse(identity?.provider);
    if (!provider.success) {
      return;
    }
    const terms = providerTerms.safeParse(assigned.terms);
    if (!terms.success) return;
    return {
      connectionId: conn.id,
      identityId: conn.identityId,
      version: conn.version,
      ownerId: conn.ownerId,
      executorId: conn.subjectId,
      externalAccount: conn.externalAccount,
      provider: provider.data,
      model: assigned.model,
      terms: terms.data,
    };
  }

  async resolve(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
    selection?: IWorkModelSelection & { defaultOnly?: boolean },
  ) {
    const bindings = await this.availableBindings(
      storeId,
      subjectId,
      capability,
    );
    return this.resolveBindings(storeId, capability, bindings, selection);
  }

  private async resolveBindings(
    storeId: string,
    capability: IProviderCapability,
    bindings: Awaited<ReturnType<ProviderConnections["availableBindings"]>>,
    selection?: IWorkModelSelection & { defaultOnly?: boolean },
  ) {
    const { modelId: requestedModelId, reasoning } = selection ?? {};
    const explicit =
      requestedModelId !== undefined && requestedModelId !== "auto";
    if (reasoning && (!explicit || capability !== "text")) {
      throw new Error(
        "Validation error. Reasoning effort requires a selected text model",
      );
    }
    const allowed = selection?.defaultOnly ? bindings.slice(0, 1) : bindings;
    const candidates = explicit
      ? allowed.filter(({ model }) => model === requestedModelId)
      : allowed;
    if (!candidates.length) {
      throw new Error(
        explicit
          ? "Validation error. The selected model is unavailable for this stage"
          : "Permission error. Provider capability is not assigned to this assistant",
      );
    }
    let failure =
      "Permission error. An active provider with a published USD work agreement is required";
    for (const assigned of candidates) {
      const connection = await this.activeConnection(storeId, assigned);
      if (!connection) {
        continue;
      }
      if (selection?.provider && connection.provider !== selection.provider) {
        failure =
          "Validation error. The selected provider is unavailable for this stage";
        continue;
      }
      if (
        capability === "image" &&
        !supportsImageWork(connection.provider, connection.model)
      ) {
        failure = "Validation error. This model does not support image work";
        continue;
      }
      if (!(await this.isOwner(connection.ownerId, storeId))) {
        failure = "Permission error. Store ownership required";
        continue;
      }
      if (reasoning) {
        const options = await providerModelReasoning(
          connection.provider,
          connection.model,
        );
        if (!options?.supportedEfforts.includes(reasoning)) {
          failure =
            "Validation error. The selected reasoning effort is unavailable for this model";
          continue;
        }
      }
      return connection;
    }
    throw new Error(failure);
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
    let connection:
      Awaited<ReturnType<ProviderConnections["resolve"]>> | undefined;
    if (scope.payer === "customer" && !scope.customerPricing) {
      connection = await this.resolve(
        storeId,
        subjectId,
        capability,
        configured,
      );
    } else if (scope.preferAssignedProvider) {
      const assigned = await this.availableBindings(
        storeId,
        subjectId,
        capability,
      );
      const eligible = assigned.filter(
        ({ model }) => !configured?.modelId || model === configured.modelId,
      );
      if (eligible.length) {
        connection = await this.resolveBindings(
          storeId,
          capability,
          eligible,
          configured,
        );
        await this.assertUsdStoreFunding(scope.storeFundingCurrencyId);
      }
    }
    if (connection) {
      if (
        (selection?.modelId &&
          selection.modelId !== "auto" &&
          selection.modelId !== connection.model) ||
        (selection?.provider && selection.provider !== connection.provider)
      ) {
        throw new Error(
          "Validation error. The selected model is unavailable for this stage",
        );
      }
      if (
        selection?.reasoning &&
        selection.reasoning !== configured?.reasoning
      ) {
        const options =
          capability === "text" &&
          selection.modelId &&
          selection.modelId !== "auto" &&
          (await providerModelReasoning(connection.provider, connection.model));
        if (
          !options ||
          !options.supportedEfforts.includes(selection.reasoning)
        ) {
          throw new Error(
            "Validation error. The selected reasoning effort is unavailable for this model",
          );
        }
      }
      return {
        ...connection,
        mode: "identity" as const,
        reasoning: selection?.reasoning ?? configured?.reasoning,
        ...(scope.preferAssignedProvider && {
          settlementPolicy: "actual-usd" as const,
        }),
      };
    }

    await this.assertStoreAgent(storeId, subjectId);
    serverCredential();
    const { model, prices, reasoning } = await this.serverWorkModel(
      capability,
      selection,
    );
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
    let fundingTerms = await this.serverWorkFundingTerms(scope.customerPricing);
    if (scope.payer === "store-owner" && scope.storeFundingCurrencyId) {
      await this.assertUsdStoreFunding(scope.storeFundingCurrencyId);
      fundingTerms = { settlementCurrency: "usd" };
    }
    const terms: IProviderTerms = {
      ...serverTerms,
      ...prices,
      ...fundingTerms,
    };
    if (scope.actualCost && terms.settlementCurrency === "usd") {
      delete terms.maxCostUsd;
      terms.settlementPolicy = "actual-usd";
    }
    return {
      mode: "server" as const,
      ownerId,
      provider: "openai" as const,
      externalAccount: "server",
      model,
      reasoning,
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

  private async serverWorkModel(
    capability: IProviderCapability,
    selection?: IWorkModelSelection,
  ) {
    if (selection?.provider && selection.provider !== "openai") {
      throw new Error(
        "Validation error. The selected provider is unavailable for this stage",
      );
    }
    const { modelId, reasoning } = selection ?? {};
    const explicit = Boolean(modelId && modelId !== "auto");
    const allowed: readonly ({ model: string } & Partial<IProviderTerms>)[] =
      serverModels[capability];
    const chosen = explicit
      ? allowed.find(({ model }) => model === modelId)
      : allowed[0];
    if (!chosen) {
      throw new Error(
        "Validation error. The selected model is unavailable for this stage",
      );
    }
    const stageModel =
      capability === "text" ? openAIStageTextModel(chosen.model) : undefined;
    if (reasoning) {
      const options =
        explicit && capability === "text"
          ? await providerModelReasoning("openai", chosen.model)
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
    const { model, ...prices } = chosen;
    return {
      model,
      prices,
      reasoning: reasoning ?? stageModel?.reasoning,
    };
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
        WorkRate.workCharge("1", terms).lt(1)
      ) {
        throw new Error(
          "Configuration error. The USD work tariff must cover the agent fee",
        );
      }
      return { ...rate, workTariff: capturedTariff };
    }
    return { workMultiplier, ...rate };
  }

  async serverWorkRate(
    capability: IProviderCapability,
    fundingTerms: TServerWorkFundingTerms,
    selection?: IWorkModelSelection,
  ) {
    const { model, prices } = await this.serverWorkModel(capability, selection);
    return {
      model,
      provider: "openai" as const,
      capability,
      ...serverTerms,
      ...prices,
      ...fundingTerms,
    };
  }

  selectableServerRates(
    capability: IProviderCapability,
    terms: IProviderTerms,
  ) {
    const { maxCostUsd, ...defaults } = serverTerms;
    return serverModels[capability].map(({ model, ...prices }) => ({
      model,
      provider: "openai" as const,
      capability,
      ...defaults,
      ...(terms.settlementPolicy === "actual-usd"
        ? { settlementPolicy: terms.settlementPolicy }
        : { maxCostUsd: terms.maxCostUsd ?? maxCostUsd }),
      ...prices,
      workMultiplier: terms.workMultiplier,
      ...(terms.settlementCurrency && {
        settlementCurrency: terms.settlementCurrency,
      }),
      ...(terms.workTariff && { workTariff: terms.workTariff }),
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
    stage: Pick<IFunnelStage, "output" | "provider">,
    funding: ICustomerWorkFunding,
    initiatingOwnerId?: string,
  ): IWorkProviderScope {
    const storeExercise =
      isStoreTest(task.openingKey) || isStoreEmployeeTraining(task.openingKey);
    let ownerId = initiatingOwnerId;
    if (storeExercise) {
      ownerId = task.customerId;
    }
    const consultation =
      !storeExercise &&
      !initiatingOwnerId &&
      !task.orderId &&
      !task.orderIds?.length &&
      (Boolean(task.offerId) || isStorefrontConsultation(task));
    return {
      payer: funding.payer,
      preferredOwnerId: ownerId,
      actualCost: true,
      ...(funding.payer === "store-owner" && {
        storeFundingCurrencyId: funding.currencyId,
        ...(consultation && { preferAssignedProvider: true }),
      }),
      ...(funding.workTariff && {
        customerPricing: {
          currencyId: funding.currencyId,
          workTariff: funding.workTariff,
        },
      }),
      ...(!funding.workTariff && { stage }),
    };
  }

  savedCredential(storeId: string, identityId: string, version: string) {
    return this.vault.read({ storeId, identityId, version });
  }

  workCredential(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
    binding: Awaited<ReturnType<ProviderConnections["resolveWork"]>>,
    selection?: IWorkModelSelection,
  ) {
    if (binding.mode === "server") {
      return serverCredential();
    }
    return this.subject.module.subjectsToIdentities.withProviderStoreLock(
      storeId,
      () => this.credential(storeId, subjectId, capability, binding, selection),
    );
  }

  async credential(
    storeId: string,
    subjectId: string,
    capability: IProviderCapability,
    expected: {
      identityId: string;
      version: string;
      model?: string;
      terms?: IProviderTerms;
    },
    selection?: Parameters<ProviderConnections["resolve"]>[3],
  ) {
    const binding = await this.resolve(
      storeId,
      subjectId,
      capability,
      selection,
    );
    if (
      binding.identityId !== expected.identityId ||
      binding.version !== expected.version ||
      (expected.model !== undefined && binding.model !== expected.model) ||
      (expected.terms &&
        JSON.stringify(binding.terms) !== JSON.stringify(expected.terms))
    ) {
      throw new Error(
        "Conflict error. Provider credential changed before dispatch",
      );
    }
    return this.vault.read({ storeId, ...expected });
  }
}
