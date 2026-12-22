import { type ITaskWorkflow as CrmTask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { KnowledgeService } from "@sps/knowledge/backend/app/api/src/lib/service";
import type {
  ICustomerWorkMemory,
  ICustomerWorkSourceVersion,
  TCustomerWorkCommand,
} from "@sps/rbac/models/subject/sdk/model";
import { orderResultKnowledgeOrigin } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { Service as SubjectService } from "../../../index";
import { Service as OrderSummary } from "../../../../startup/ecommerce/customer-work/order-summary";
import { Service as SkillSelection } from "../../../../startup/ecommerce/customer-work/skill-selection";
import type { ISkillReferenceScope } from "../skill-selection";
import { criteria, isStorefrontConsultation } from "../utils";

type TMemoryCommand = Extract<
  TCustomerWorkCommand,
  { operation: "remember" | "forget" }
>;

interface IMemoryScope {
  customerId: string;
  profileId: string;
  storeId: string;
}

interface IReferenceScope extends ISkillReferenceScope {
  senderProfileId?: string;
  memory?: IMemoryScope;
}

interface IReferenceContext {
  content: string;
  productNames: string[];
  sourceVersions: ICustomerWorkSourceVersion[];
  knowledgeCandidateVersions: ICustomerWorkSourceVersion[];
  knowledgeSourceIds: string[];
  personalKnowledgeSourceIds: string[];
  skillGuidance?: string;
}

const notePattern =
  /^(?:\/?(?:запомни|remember)\s*[:,]\s*|\/(?:запомни|remember)\s+|запомни\s+|remember\s+that\s+|(?:recuerda|guarda)\s+que\s+)(?!(?:для|for)\s)(?:(?:что|that)\s+)?([\s\S]+)$/iu;

function personalMemoryCommand(text?: string | null) {
  const message = text?.trim() ?? "";
  const questionFirst = notePattern.test(message)
    ? null
    : message.match(/^([^\r\n]+\?)\r?\n+([\s\S]+)$/u);
  const directive = questionFirst?.[2].trim() ?? message;
  const general = directive.match(notePattern);
  const note = general?.[1].trim();
  if (!note) {
    return undefined;
  }
  const questionLast = note.match(
    /(?:\r?\n+|(?<=[.!])[ \t]+)([^.!?\r\n]+\?)$/u,
  );
  const boundary = questionLast?.index;
  return {
    note: boundary === undefined ? note : note.slice(0, boundary).trim(),
    question: [questionFirst?.[1], questionLast?.[1].trim()]
      .filter(Boolean)
      .join("\n"),
  };
}

export function isPersonalMemoryCommand(text?: string | null) {
  return Boolean(personalMemoryCommand(text));
}

function storedRemainder(metadata?: Record<string, unknown> | null) {
  return metadata?.customerWorkMemoryQuestion;
}

export function isMemoryOnlyMessage(
  text?: string | null,
  metadata?: Record<string, unknown> | null,
) {
  const remainder = storedRemainder(metadata);
  if (remainder !== undefined) {
    return remainder === "";
  }
  return personalMemoryCommand(text)?.question === "";
}

export function customerWorkInputText(
  text?: string | null,
  metadata?: Record<string, unknown> | null,
) {
  const remainder = storedRemainder(metadata);
  if (remainder !== undefined) {
    return typeof remainder === "string" ? remainder : (text ?? "");
  }
  return personalMemoryCommand(text)?.question ?? text ?? "";
}

export class Service {
  constructor(private readonly subject: SubjectService) {}

  private get social() {
    return this.subject.modules.social;
  }

  private get sources() {
    return this.subject.modules.knowledge.source;
  }

  private get knowledge() {
    return new KnowledgeService({ source: this.sources });
  }

  private async personalSourceIds(
    scope: Pick<IMemoryScope, "profileId"> & { storeId?: string },
  ) {
    const links =
      await this.social.profilesToKnowledgeModuleSources.findWithScopes({
        params: {
          filters: {
            and: [
              ...criteria({
                profileId: scope.profileId,
                variant: "customer-memory",
              }).params.filters.and,
            ],
          },
        },
      });
    return links
      .filter(
        ({ projectId, offerId, storeId }) =>
          !offerId &&
          !projectId &&
          (storeId ?? null) === (scope.storeId ?? null),
      )
      .map(({ knowledgeModuleSourceId }) => knowledgeModuleSourceId);
  }

  private async personalSources(scope: IMemoryScope) {
    const [profileIds, legacyStoreIds] = await Promise.all([
      this.personalSourceIds({ profileId: scope.profileId }),
      this.personalSourceIds(scope),
    ]);
    const sources = await this.sources.findSourcesByIds([
      ...new Set([...profileIds, ...legacyStoreIds]),
    ]);
    return sources
      .filter(
        ({ variant, slug }) =>
          variant === "customer-memory" &&
          slug.startsWith(`customer-memory-${scope.profileId}-`),
      )
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime() ||
          a.id.localeCompare(b.id),
      );
  }

  async memory(scope: IMemoryScope): Promise<ICustomerWorkMemory | undefined> {
    const session = await this.subject.authenticationMe({
      subjectId: scope.customerId,
    });
    if (!session?.authenticated) {
      return undefined;
    }
    const notes = await this.personalSources(scope);
    return {
      notes: notes.map(({ id, content }) => ({ id, text: content })),
    };
  }

  async record(scope: IMemoryScope, command: TMemoryCommand) {
    const session = await this.subject.authenticationMe({
      subjectId: scope.customerId,
    });
    if (!session?.authenticated) {
      throw new Error("Forbidden error. Sign in to save personal notes");
    }
    if (command.operation === "forget" || command.sourceId) {
      const sources = await this.personalSources(scope);
      const source = sources.find(({ id }) => id === command.sourceId);
      if (!source) {
        throw new Error("Not Found error. The personal note is unavailable");
      }
      if (command.operation === "forget") {
        await this.sources.deleteSourceWithDerivedData(source.id);
        return;
      }
      const updated = await this.sources.updateSource({
        sourceId: source.id,
        content: command.text,
        expectedContentHash: source.contentHash,
      });
      if (!updated) {
        throw new Error("Conflict error. The personal note changed");
      }
      return this.indexPersonalNote(updated.id);
    }
    const slug = `customer-memory-${scope.profileId}-${command.operationKey}`;
    const saved = await this.sources.upsertSourceBySlug(
      {
        slug,
        variant: "customer-memory",
        title: "Personal note",
        content: command.text,
      },
      true,
    );
    const [source] = await this.sources.lock([saved.id]);
    if (!source) {
      throw new Error("Not Found error. The personal note is unavailable");
    }
    if (
      source.variant !== "customer-memory" ||
      source.content !== command.text
    ) {
      throw new Error(
        "Conflict error. This request key belongs to another personal note",
      );
    }
    const links =
      await this.social.profilesToKnowledgeModuleSources.findWithScopes(
        criteria({ knowledgeModuleSourceId: source.id }),
      );
    if (links.length) {
      if (
        links.some(
          (link) =>
            link.variant !== "customer-memory" ||
            link.profileId !== scope.profileId ||
            (link.storeId && link.storeId !== scope.storeId) ||
            link.projectId ||
            link.offerId,
        )
      ) {
        throw new Error(
          "Conflict error. The personal note already belongs to another scope",
        );
      }
    } else {
      await this.social.profilesToKnowledgeModuleSources.create({
        data: {
          variant: "customer-memory",
          profileId: scope.profileId,
          knowledgeModuleSourceId: source.id,
        },
      });
    }
    return this.indexPersonalNote(source.id);
  }

  private async indexPersonalNote(sourceId: string) {
    await this.knowledge.indexAuthorizedSource({ sourceId });
    return sourceId;
  }

  async memoryIntent(customerId: string, text: string) {
    const memory = personalMemoryCommand(text);
    if (!memory || text.startsWith("/")) {
      return memory;
    }
    const session = await this.subject.authenticationMe({
      subjectId: customerId,
    });
    return session?.authenticated ? memory : undefined;
  }

  async rememberFromMessage(
    scope: IMemoryScope,
    input: { text: string; taskId: string; operationKey: string },
    memory = personalMemoryCommand(input.text),
  ) {
    if (!memory) {
      return undefined;
    }
    const { note: text } = memory;
    if (!text || text.length > 2000) {
      throw new Error(
        "Validation error. Personal notes accept up to 2000 characters",
      );
    }
    const command = {
      operation: "remember" as const,
      text,
      storeId: scope.storeId,
      taskId: input.taskId,
      operationKey: input.operationKey,
    };
    return this.record(scope, command);
  }

  private async profileSourceIds(task: CrmTask, profileId: string) {
    const links =
      await this.social.profilesToKnowledgeModuleSources.findWithScopes(
        criteria({ profileId }),
      );
    const storefront = isStorefrontConsultation(task);
    return links
      .filter(
        (link) =>
          (link.variant === "default" ||
            (!storefront && link.variant === "product-specification")) &&
          (!link.storeId || link.storeId === task.storeId) &&
          (!link.offerId || (!storefront && link.offerId === task.offerId)) &&
          !link.projectId,
      )
      .map(({ knowledgeModuleSourceId }) => knowledgeModuleSourceId);
  }

  async productContext(task: CrmTask) {
    const facts: string[] = [];
    const productNames = new Set<string>();
    const storefront = isStorefrontConsultation(task);
    if (!storefront && task.productId && task.offerId) {
      const [product, offer] = await Promise.all([
        this.subject.modules.ecommerce.product.findById({ id: task.productId }),
        this.subject.modules.ecommerce.storesToProducts.findById({
          id: task.offerId,
        }),
      ]);
      if (
        product &&
        product.variant !== "hidden" &&
        offer?.variant !== "hidden" &&
        offer?.storeId === task.storeId &&
        offer.productId === product.id
      ) {
        const productTitle =
          product.title?.en ?? product.title?.ru ?? product.adminTitle;
        const name = [productTitle, offer.configurationKey]
          .filter(Boolean)
          .join(" / ");
        productNames.add(name);
        facts.push(`Selected product: ${name}`);
      }
    }
    if (!storefront && (task.orderId || task.orderIds?.length)) {
      const orders = await new OrderSummary(this.subject).forRun(task);
      if (orders.length) {
        for (const { items } of orders) {
          for (const item of items) {
            productNames.add(
              [item.product, item.variant].filter(Boolean).join(" / "),
            );
          }
        }
        facts.push(
          "Verified order data. Use the named items for product questions. If several items match, ask which one the buyer means.",
          JSON.stringify(orders),
        );
      }
    }
    return { content: facts.join("\n"), productNames: [...productNames] };
  }

  async context(
    task: CrmTask,
    scope: IReferenceScope,
    question: string,
    messageProducts?: { content: string; productNames: string[] },
  ): Promise<IReferenceContext> {
    const products = messageProducts ?? (await this.productContext(task));
    let memory;
    if (
      scope.memory?.customerId === task.customerId &&
      scope.memory.storeId === task.storeId
    ) {
      memory = scope.memory;
    }
    const senderProfileId = scope.senderProfileId;
    const [skills, employeeIds, senderIds, scopedNoteIds, profileNoteIds] =
      await Promise.all([
        new SkillSelection(this.subject).selected(task, scope, question),
        scope.agentProfileId
          ? this.profileSourceIds(task, scope.agentProfileId)
          : [],
        senderProfileId && senderProfileId !== scope.agentProfileId
          ? this.profileSourceIds(task, senderProfileId)
          : [],
        memory
          ? Promise.all([
              this.personalSourceIds(memory),
              this.personalSourceIds({ profileId: memory.profileId }),
            ]).then((groups) => groups.flat())
          : [],
        senderProfileId
          ? this.personalSourceIds({ profileId: senderProfileId })
          : [],
      ]);
    const employeeSources = new Set(employeeIds);
    if (employeeSources.size) {
      const skillLinks = await this.social.skillsToKnowledgeModuleSources.find({
        params: {
          filters: {
            and: [
              { column: "variant", method: "eq", value: "default" },
              {
                column: "knowledgeModuleSourceId",
                method: "inArray",
                value: [...employeeSources],
              },
            ],
          },
        },
      });
      const selectedSkillIds = new Set(skills.map(({ id }) => id));
      const permittedSkillSources = new Set<string>();
      for (const { skillId, knowledgeModuleSourceId: id } of skillLinks) {
        employeeSources.delete(id);
        if (selectedSkillIds.has(skillId)) {
          permittedSkillSources.add(id);
        }
      }
      for (const id of permittedSkillSources) {
        employeeSources.add(id);
      }
    }

    const customerNotes = new Set([...scopedNoteIds, ...profileNoteIds]);
    const personal = new Set([...senderIds, ...customerNotes]);
    const candidates = [...new Set([...employeeSources, ...personal])];
    const sources = candidates.length
      ? await this.sources.findSourcesByIds(candidates)
      : [];
    const buyerProfiles = [senderProfileId, memory?.profileId].filter(
      (id): id is string => Boolean(id),
    );
    const allowed = new Map(
      sources
        .filter(({ id, variant, slug, contentHash }) => {
          if (!contentHash || variant === "hidden") {
            return false;
          }
          if (variant !== "customer-memory") {
            return !customerNotes.has(id);
          }
          if (!customerNotes.has(id)) {
            return false;
          }
          // Canonical personal sources carry their owner's profile in the slug.
          for (const prefix of ["personal-profile-", "customer-memory-"]) {
            if (slug.startsWith(prefix)) {
              return buyerProfiles.some((profileId) =>
                slug.startsWith(`${prefix}${profileId}-`),
              );
            }
          }
          return true;
        })
        .map((source) => [source.id, source]),
    );
    const knowledgeSourceIds = candidates.filter((id) => allowed.has(id));
    const knowledgeCandidateVersions = knowledgeSourceIds.flatMap((id) => {
      const source = allowed.get(id);
      if (!source) {
        return [];
      }
      const origin = customerNotes.has(id)
        ? orderResultKnowledgeOrigin(source.slug)
        : undefined;
      return [
        {
          id,
          version: source.contentHash,
          ...(origin &&
            (origin.profileId === senderProfileId ||
              origin.profileId === memory?.profileId) && {
              orderResultPath: origin.path,
            }),
        },
      ];
    });
    const personalKnowledgeSourceIds = knowledgeSourceIds.filter((id) =>
      personal.has(id),
    );
    const mentions = new Set(
      Array.from(
        question.matchAll(/(?:^|\s)[@/]([\p{L}\p{N}._-]+)(?=\s|$)/gu),
        ([, slug]) => slug.toLowerCase(),
      ),
    );
    const skillGuidance = skills.length
      ? skills
          .map(({ title, description, slug }) =>
            mentions.has(slug?.toLowerCase())
              ? `Requested skill: ${title}\n${description}`
              : `${title}\n${description}`,
          )
          .join("\n\n")
      : undefined;

    return {
      ...products,
      sourceVersions: [],
      knowledgeCandidateVersions,
      knowledgeSourceIds,
      personalKnowledgeSourceIds,
      skillGuidance,
    };
  }
}
