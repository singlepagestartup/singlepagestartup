import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { getHttpErrorType } from "@sps/backend-utils";
import { ProviderRejected } from "@sps/shared-third-parties";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IModel as IChat } from "@sps/social/models/chat/sdk/model";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import {
  PROVIDER_MODEL_SELECTION_METADATA_KEY,
  providerModelSelection,
  type IProviderModelSelection,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { Service as Subject } from "../../../index";
import { Service as ProfileSources } from "../../../../startup/social-module/profile/knowledge/sources";
import {
  customerWorkAttachments,
  customerWorkAttachmentDigest,
  isCustomerWorkImage,
  prepareCustomerWorkAttachments,
  storeCustomerWorkAttachments,
} from "../../../ecommerce/customer-work/media";
import { criteria } from "../../../ecommerce/customer-work/utils";
import { AgentCredentialUnavailable } from "../../../provider-connections";
import type { IStoreEmployeeTrainingScope } from "../employees";
import type { ICustomerWorkSourceVersion } from "@sps/rbac/models/subject/sdk/model";

import { McpSenderSession } from "../../../../startup/social-module/profile/mcp/sender-session";

interface ITrainingMessage {
  senderAccessToken?: string;
  actorId: string;
  actorProfileId: string;
  chat: IChat;
  threadId: string;
  text: unknown;
  sourceSystemId?: string;
  selection?: IProviderModelSelection;
  attachments: File[];
}

interface ITrainingReference extends ICustomerWorkSourceVersion {
  text: string;
}

export function employeeTrainingNote(text: string) {
  const command =
    /^(?:запомни(?: с изображением)?|remember(?: with image)?)(?=\s|[:,.!?]|$)[\s:,.]*(?:что\s+|that\s+)?([\s\S]*)$/iu.exec(
      text.trim(),
    );
  return command?.[1].trim();
}

/** Text-only follow-ups can point back to a previously uploaded photograph. */
export function refersToTrainingImage(
  question: string,
  followsUpload: boolean,
) {
  const image =
    /фото|картинк|изображени|обложк|скриншот|рисунк|рисунок|сним(?:ок|к)|иллюстрац|\b(?:images?|photos?|photographs?|pictures?|screenshots?|covers?|illustrations?)\b/iu;
  const reference =
    /последн|предыдущ|прислан|приложен|прикрепл|отправлен|выше|эту|этой|этом|\b(?:attached|previous|last|latest|this|that|above|uploaded)\b/iu;
  const inspection =
    /что (?:на|в )|как (?:тебе|выглядит)|посмотри|анализир|разбери|проверь|проверить|оцени|опиш|описани|изображ[её]н|видн|нарисован|показан|прочитай|написан|цвет|композици|фон|\b(?:inspect|review|describe|see|visible|shows?|showing|says?|on|in|colou?r|design|layout|background)\b/iu;
  if (
    image.test(question) &&
    (reference.test(question) || inspection.test(question))
  ) {
    return true;
  }
  if (
    /что (?:на н[её]м|на ней)|что (?:(?:здесь|тут|там) )?изображено|\bwhat (?:is|can you see) in (?:it|this)\b/iu.test(
      question,
    )
  ) {
    return true;
  }
  return (
    followsUpload &&
    /что (?:это|там|скажешь|думаешь|(?:ты )?видишь)|как тебе|оцени|какого цвета|опиши|\b(?:what do you think|what is this|what do you see|what colou?r|describe (?:it|this))\b/iu.test(
      question,
    )
  );
}

export class EmployeeTrainingUnavailable extends Error {
  constructor() {
    super(
      "Permission error. Employee training is unavailable for this configuration",
    );
  }
}

export class Service {
  constructor(private readonly subject: Subject) {}

  async send(input: ITrainingMessage) {
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if ((!text && !input.attachments.length) || text.length > 8000) {
      throw new Error(
        "Validation error. Send a file or a training message of up to 8000 characters",
      );
    }
    const note = employeeTrainingNote(text);
    const withImage =
      /^(?:запомни с изображением|remember with image)(?=[:\s,.!?]|$)/iu.test(
        text,
      );
    if (
      note !== undefined &&
      (!note || note.length > 2000 || /^[!?]+$/.test(note))
    ) {
      throw new Error(
        "Validation error. Include a training note of up to 2000 characters",
      );
    }
    const social = this.subject.modules.social;
    const saved = await this.subject.repository.withSubjectLock(
      { subjectId: input.actorId, savepoint: Boolean(note) },
      async () => {
        const scope = await this.subject.storeEmployees.scopeForChat(
          input.actorId,
          input.chat,
          input.threadId,
        );
        if (input.actorProfileId !== scope.actorProfileId) {
          throw new Error(
            "Not Found error. Employee training profile is unavailable",
          );
        }

        const attachments = await prepareCustomerWorkAttachments(
          input.attachments,
        );
        const key = createHash("sha256")
          .update(
            [
              scope.chatId,
              scope.threadId,
              input.sourceSystemId || randomUUID(),
            ].join(":"),
          )
          .digest("hex");
        const sourceSystemId = `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}${key}`;
        const [previous] = await social.message.find(
          criteria({ sourceSystemId }),
        );
        if (previous) {
          const [[author], [placement]] = await Promise.all([
            social.profilesToMessages.find(
              criteria({
                variant: "default",
                messageId: previous.id,
                profileId: scope.actorProfileId,
              }),
            ),
            social.threadsToMessages.find(
              criteria({ messageId: previous.id, threadId: scope.threadId }),
            ),
          ]);
          const savedSelection = providerModelSelection.safeParse(
            previous.metadata?.[PROVIDER_MODEL_SELECTION_METADATA_KEY],
          ).data;
          const savedFiles = customerWorkAttachments(previous);
          if (
            !author ||
            !placement ||
            previous.description !== text ||
            !isDeepStrictEqual(savedSelection, input.selection) ||
            savedFiles.length !== attachments.length ||
            savedFiles.some(({ name, mimeType, digest }, index) => {
              const attachment = attachments[index];
              return (
                name !== attachment.name ||
                mimeType !== attachment.mimeType ||
                digest !== customerWorkAttachmentDigest(attachment)
              );
            })
          ) {
            throw new Error(
              "Conflict error. This request key belongs to another message",
            );
          }
        }

        let message = previous;
        if (!message) {
          const stored = await storeCustomerWorkAttachments(
            this.subject,
            attachments,
            input.actorId,
          );
          let replyImage;
          if (text && note === undefined) {
            const current = [...stored].reverse().find(isCustomerWorkImage);
            if (current) {
              replyImage = { id: current.id, digest: current.digest };
            } else if (
              !stored.length &&
              (refersToTrainingImage(text, true) ||
                /\.(?:jpe?g|png|webp)\b/i.test(text))
            ) {
              replyImage = await this.subject.customerWork.priorEmployeeImage(
                scope,
                text,
              );
            }
          }
          const metadata = {
            ...(text &&
              note === undefined && {
                employeeTrainingReplyImage: replyImage ?? null,
              }),
            ...(input.selection && {
              [PROVIDER_MODEL_SELECTION_METADATA_KEY]: input.selection,
            }),
            ...(stored.length && { customerWorkAttachments: stored }),
          };
          message = await this.write(scope, {
            profileId: scope.actorProfileId,
            text,
            sourceSystemId,
            metadata: Object.keys(metadata).length ? metadata : undefined,
          });
        }
        if (note) {
          const sources = new ProfileSources(this.subject);
          let sourceId;
          if (previous) {
            const [confirmation] = await social.message.find(
              criteria({
                sourceSystemId: this.replyKey(message.id, "indexed"),
              }),
            );
            if (confirmation) {
              return { message };
            }
            sourceId = await this.noteSourceId(scope, message.id, note);
            if (!sourceId) {
              throw new Error(
                "Conflict error. The original training note is no longer linked to this message",
              );
            }
          } else {
            const source = await sources.save({
              slug: `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX.replace(/:$/, "")}-${message.id}`,
              title: note.split("\n")[0].slice(0, 100),
              content: note,
              profileId: scope.profileId,
              storeId: scope.storeId,
              messageId: message.id,
            });
            sourceId = source.id;
            const files = customerWorkAttachments(message);
            const images = files.filter(isCustomerWorkImage);
            if (withImage && !files.length) {
              const image = await this.subject.customerWork.priorEmployeeImage(
                scope,
                "присланное изображение",
              );
              if (!image) {
                throw new Error(
                  "Validation error. Attach the reference image in this thread first.",
                );
              }
              await this.subject.modules.knowledge.source.attachPrivateImage(
                sourceId,
                image,
              );
            } else {
              if (withImage && !images.length) {
                throw new Error("Validation error. Attach a reference image.");
              }
              for (const image of images) {
                await this.subject.modules.knowledge.source.attachPrivateImage(
                  sourceId,
                  image,
                );
              }
            }
          }
          await sources.index(sourceId, await sources.knowledgeFor(scope));
          const activeScope = await this.subject.storeEmployees.scopeForChat(
            input.actorId,
            input.chat,
            input.threadId,
          );
          if (!isDeepStrictEqual(scope, activeScope)) {
            throw new Error(
              "Not Found error. Employee training profile is unavailable",
            );
          }
          const reply = this.isRussian(text)
            ? "Заметка сохранена и доступна для поиска."
            : "The note was saved and is searchable.";
          await this.reply(scope, `${message.id}:indexed`, reply, sourceId);
          return { message };
        }
        if (!text || previous) {
          return { message };
        }

        if (input.senderAccessToken) {
          await new McpSenderSession().save(
            message.id,
            input.actorId,
            input.senderAccessToken,
          );
        }
        return { message };
      },
    );
    return saved.message;
  }

  private isRussian(text: string) {
    return /\p{Script=Cyrillic}/u.test(text);
  }

  private replyKey(messageId: string, status?: "indexed") {
    const base = `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}reply:${messageId}`;
    return status ? `${base}:${status}` : base;
  }

  private async noteSourceId(
    scope: IStoreEmployeeTrainingScope,
    messageId: string,
    note: string,
  ) {
    const { social, knowledge } = this.subject.modules;
    const links = await social.messagesToKnowledgeModuleSources.find(
      criteria({ messageId, kind: "origin" }),
    );
    if (links.length !== 1) {
      return undefined;
    }
    const id = links[0].knowledgeModuleSourceId;
    const [source] = await knowledge.source.lock([id]);
    const profileLinks =
      await social.profilesToKnowledgeModuleSources.findWithScopes(
        criteria({ knowledgeModuleSourceId: id }),
      );
    const [link] = profileLinks;
    if (
      source?.variant !== "default" ||
      source.content !== note ||
      profileLinks.length !== 1 ||
      link.profileId !== scope.profileId ||
      (link.storeId && link.storeId !== scope.storeId) ||
      link.variant !== "default" ||
      link.offerId ||
      link.projectId
    ) {
      return undefined;
    }
    return id;
  }

  private async write(
    scope: IStoreEmployeeTrainingScope,
    input: {
      profileId: string;
      text: string;
      sourceSystemId: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const social = this.subject.modules.social;
    const message = await social.message.createWorkMessage({
      description: input.text,
      sourceSystemId: input.sourceSystemId,
      metadata: input.metadata,
    });
    await social.profilesToMessages.create({
      data: { messageId: message.id, profileId: input.profileId },
    });
    await social.chatsToMessages.create({
      data: { messageId: message.id, chatId: scope.chatId },
    });
    await social.threadsToMessages.append({
      // A PostgreSQL transaction can span several messages. Record their actual placement times.
      data: {
        messageId: message.id,
        threadId: scope.threadId,
        createdAt: new Date(),
      },
    });
    return message;
  }

  private async reply(
    scope: IStoreEmployeeTrainingScope,
    messageId: string,
    text: string,
    sourceId?: string,
  ) {
    return this.write(scope, {
      profileId: scope.profileId,
      text,
      sourceSystemId: this.replyKey(messageId),
      metadata: withSocialMessageSystemMetadata({
        source: "crm.employee-training",
        metadata: sourceId ? { employeeTrainingSourceId: sourceId } : undefined,
      }),
    });
  }

  async deliver(requesterId: string, executorId: string, messageId: string) {
    const {
      storeEmployees,
      modules: { social },
    } = this.subject;
    const employee = await storeEmployees.directEmployee(
      requesterId,
      executorId,
    );
    if (!employee) {
      return;
    }
    const input = {
      requesterId,
      executorId,
      storeId: employee.storeId,
      messageId,
    };
    const sourceSystemId = this.replyKey(messageId);
    const [existing] = await social.message.find(criteria({ sourceSystemId }));
    if (existing) {
      return;
    }
    const executions = await this.subject.workExecutions();
    let result: { text: string; executionId?: string };
    try {
      const scope = await storeEmployees.requireDirectMessage(input);
      const context = await this.subject.customerWork.directEmployeeContext(
        scope,
        messageId,
      );
      const messages = [
        {
          role: "system" as const,
          content:
            "You are a store employee talking privately with the store owner. Answer their questions and discuss instructions. Only an explicit save command changes stored knowledge. Never claim to have saved a note or performed an action you did not perform.",
        },
        ...context.messages,
      ];
      result = await executions.dispatchDirectMessage({
        ...input,
        request: {
          messages,
          requestedModelId: context.requestedModelId,
          requestedReasoning: context.requestedReasoning,
          inputAttachments:
            "inputAttachments" in context
              ? context.inputAttachments
              : undefined,
          sourceVersions: context.sourceVersions,
        },
      });
    } catch (error) {
      const message = await social.message.findById({ id: messageId });
      if (!message) {
        return;
      }
      const ru = this.isRussian(message.description ?? "");
      const detail = error instanceof Error ? error.message : "";
      if (
        error instanceof AgentCredentialUnavailable ||
        detail.startsWith("Configuration error.")
      ) {
        result = {
          text: ru
            ? "Проверьте подключение текстовой модели и счета для оплаты работы сотрудника."
            : "Check the employee’s text model connection and work funding accounts.",
        };
      } else if (
        detail ===
        "Payment required. Insufficient available wallet balance to settle actual work"
      ) {
        // The provider already answered. Let the queue retry settlement on
        // the saved execution, without issuing another model request.
        throw error;
      } else if (detail.startsWith("Payment required.")) {
        result = {
          text: ru
            ? "Проверьте остаток на счёте магазина для оплаты работы сотрудника."
            : "Check the balance of the store’s work funding account.",
        };
      } else if (
        error instanceof ProviderRejected ||
        /^Conflict error\. Direct execution is (failed|unknown|empty)/.test(
          detail,
        )
      ) {
        result = {
          text: ru
            ? "Не удалось получить ответ от провайдера."
            : "The provider could not return a reply.",
        };
      } else if ([403, 404].includes(getHttpErrorType(error).status)) {
        return;
      } else {
        throw error;
      }
    }
    await this.subject.repository.withSubjectLock(
      { subjectId: requesterId },
      async () => {
        const scope = await storeEmployees.requireDirectMessage(input);
        const [previous] = await social.message.find(
          criteria({ sourceSystemId }),
        );
        if (previous) {
          return;
        }
        const output = await this.reply(scope, messageId, result.text);
        if (result.executionId) {
          await executions.linkDirectReply({
            executionId: result.executionId,
            messageId: output.id,
          });
        }
        await social.profilesToMessages.markRead({
          profileId: scope.profileId,
          messageId,
        });
      },
    );
  }

  async knowledgeScope(scope: IStoreEmployeeTrainingScope) {
    const { knowledge, social } = this.subject.modules;
    const links = await social.profilesToKnowledgeModuleSources.findWithScopes({
      params: {
        filters: {
          and: [
            {
              column: "profileId",
              method: "inArray",
              value: [scope.profileId, scope.actorProfileId],
            },
          ],
        },
      },
    });
    const defaultIds = new Set<string>();
    const personalIds = new Set<string>();
    const managerIds = new Set<string>();
    for (const link of links) {
      if (
        link.offerId ||
        link.projectId ||
        (link.storeId && link.storeId !== scope.storeId)
      ) {
        continue;
      }
      const actor = link.profileId === scope.actorProfileId;
      if (
        (actor || link.profileId === scope.profileId) &&
        link.variant === "default"
      ) {
        defaultIds.add(link.knowledgeModuleSourceId);
        if (actor) {
          managerIds.add(link.knowledgeModuleSourceId);
        }
      }
      if (actor && link.variant === "customer-memory") {
        personalIds.add(link.knowledgeModuleSourceId);
        managerIds.add(link.knowledgeModuleSourceId);
      }
    }
    const ids = [...new Set([...defaultIds, ...personalIds])];
    const sources = await knowledge.source.findSourcesByIds(ids);
    const candidates = sources.filter(
      ({ id, variant }) =>
        (variant === "default" && defaultIds.has(id)) ||
        (variant === "customer-memory" && personalIds.has(id)),
    );
    return {
      storeId: scope.storeId,
      subjectId: scope.subjectId,
      knowledgeSourceIds: candidates.map(({ id }) => id),
      knowledgeCandidateVersions: candidates.map(({ id, contentHash }) => ({
        id,
        version: contentHash,
      })),
      personalKnowledgeSourceIds: candidates
        .filter(({ id }) => managerIds.has(id))
        .map(({ id }) => id),
    };
  }

  async references(
    scope: Awaited<ReturnType<Service["knowledgeScope"]>>,
    question: string,
  ): Promise<ITrainingReference[]> {
    if (!scope.knowledgeSourceIds.length) {
      return [];
    }
    const knowledge = await new ProfileSources(this.subject).knowledgeFor(
      scope,
    );
    const excerpts = await knowledge.searchAuthorizedSources({
      sourceIds: scope.knowledgeSourceIds,
      personalSourceIds: scope.personalKnowledgeSourceIds,
      query: question,
      topK: 4,
      finalTopK: 4,
    });
    const versions = new Map(
      scope.knowledgeCandidateVersions.map(({ id, version }) => [id, version]),
    );
    return excerpts.flatMap(
      ({ sourceId, sourceTitle, sourceVersion, text }) => {
        const version = sourceId && versions.get(sourceId);
        if (!sourceId || !version || sourceVersion !== version) {
          return [];
        }
        return [
          {
            id: sourceId,
            version,
            text: `### ${sourceTitle || "Source"}\n\n${text.slice(0, 1800)}`,
          },
        ];
      },
    );
  }
}
