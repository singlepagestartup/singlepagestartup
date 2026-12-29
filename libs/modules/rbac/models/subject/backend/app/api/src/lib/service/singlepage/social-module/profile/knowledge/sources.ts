import { getKnowledgeConfiguration } from "@sps/knowledge/backend/app/api/src/lib/configuration";
import { createKnowledgeEmbeddingClient } from "@sps/knowledge/backend/app/api/src/lib/embedding";
import type { IStoreEmployeeTrainingScope } from "../../../ecommerce/store/employees";
import { readKnowledgeUserContext } from "@sps/shared-utils";
import { createHash, randomUUID } from "node:crypto";
import { Service as KnowledgeService } from "@sps/knowledge/backend/app/api/src/lib/service";
import { MediaService } from "@sps/knowledge/backend/app/api/src/lib/service/media";
import type { Service as Subject } from "../../../index";
import { criteria } from "../../../ecommerce/customer-work/utils";

interface ISaveSource {
  profileId: string;
  storeId?: string;
  slug?: string;
  title: string;
  content: string;
  orderIndex?: number;
  messageId?: string;
  files?: File[];
}

export class Service {
  constructor(private readonly subject: Subject) {}

  get knowledge() {
    return new KnowledgeService({
      source: this.subject.modules.knowledge.source,
    });
  }

  async knowledgeFor(
    employee?: Pick<IStoreEmployeeTrainingScope, "storeId" | "subjectId">,
  ) {
    if (!employee) return this.knowledge;
    const { storeId, subjectId } = employee;
    const config = getKnowledgeConfiguration().embedding;
    if (config.provider === "llm") {
      throw new Error(
        "Configuration error. Employee knowledge requires an OpenAI or OpenRouter embedding index",
      );
    }
    const providers = this.subject.providerConnections;
    const binding = await providers.resolve(storeId, subjectId, "embedding", {
      provider: config.provider,
      modelId: config.model,
    });
    const embeddingClient = createKnowledgeEmbeddingClient(config, (start) =>
      providers.sendRequest(storeId, subjectId, binding, start),
    );
    const source = this.subject.modules.knowledge.source;
    const media = new MediaService({
      readFile: (file) => source.readFileBytes(file),
      resolveModel: async (capability) => {
        const selected = await providers.resolve(
          storeId,
          subjectId,
          capability,
          { provider: binding.provider },
          "knowledge-material",
        );
        if (
          selected.provider !== binding.provider ||
          selected.connectionId !== binding.connectionId ||
          selected.identityId !== binding.identityId ||
          selected.version !== binding.version
        ) {
          throw new Error(
            "Conflict error. Agent provider credential changed during Knowledge file analysis",
          );
        }
        return {
          provider: selected.provider,
          model: selected.model,
          maxOutputTokens: selected.terms.maxOutputTokens,
          sendRequest: (start) =>
            providers.sendRequest(storeId, subjectId, binding, start),
        };
      },
    });
    return new KnowledgeService({ source, embeddingClient, media });
  }

  async create(
    actorId: string,
    input: ISaveSource,
    knowledge = this.knowledge,
  ) {
    return this.subject.repository.withSubjectLock(
      { subjectId: actorId, savepoint: true },
      async () => {
        const source = await this.save(input);
        if (input.files?.length) {
          if (source.indexedContentHash) {
            const stored =
              await this.subject.modules.knowledge.source.sourceFiles(
                source.id,
              );
            if (stored.length !== input.files.length) {
              throw new Error(
                "Conflict error. The request key belongs to different files.",
              );
            }
            for (const [index, upload] of input.files.entries()) {
              const bytes = Buffer.from(await upload.arrayBuffer());
              const file =
                await this.subject.modules.knowledge.source.readPrivateMaterial(
                  source.id,
                  stored[index].file.id,
                );
              if (
                file.name !== upload.name ||
                file.digest !== createHash("sha256").update(bytes).digest("hex")
              ) {
                throw new Error(
                  "Conflict error. The request key belongs to different files.",
                );
              }
            }
            return { source };
          }
          return this.edit(
            {
              sourceId: source.id,
              title: input.title,
              content: input.content,
              files: input.files,
            },
            knowledge,
          );
        }
        return this.index(source.id, knowledge);
      },
    );
  }

  async edit(
    input: {
      sourceId: string;
      title: string;
      content: string;
      expectedContentHash?: string;
      expectedTitle?: string;
      files?: File[];
      removeFileIds?: string[];
    },
    knowledge = this.knowledge,
  ) {
    return knowledge.source.withTransaction(async (scope) => {
      const [current] = await scope.lock([input.sourceId]);
      if (!current) {
        throw new Error("Not Found error. Knowledge Source is unavailable.");
      }
      if (
        (input.expectedTitle !== undefined &&
          input.expectedTitle !== current.title) ||
        (input.expectedContentHash !== undefined &&
          input.expectedContentHash !== current.contentHash)
      ) {
        throw new Error(
          "Conflict error. Knowledge Source changed. Refresh and retry.",
        );
      }
      const saved = await scope.updateSource({
        sourceId: current.id,
        title: input.title,
        content: readKnowledgeUserContext(input.content),
      });
      if (!saved) {
        throw new Error("Conflict error. Knowledge Source changed.");
      }
      await scope.editMaterials(
        current.id,
        input.files ?? [],
        input.removeFileIds ?? [],
      );
      const indexed = await knowledge.rebuildFiles(current.id, scope);
      if (
        !indexed ||
        !indexed.indexedContentHash ||
        indexed.contentHash !== indexed.indexedContentHash
      ) {
        throw new Error("Knowledge index could not be published.");
      }
      return { source: indexed };
    });
  }

  async save(input: ISaveSource) {
    const { knowledge, social } = this.subject.modules;
    const { profileId, storeId, title, content, orderIndex, messageId } = input;
    const saved = await knowledge.source.upsertSourceBySlug(
      {
        slug: input.slug ?? `profile-knowledge-${randomUUID()}`,
        title,
        content,
        variant: "default",
      },
      true,
    );
    const [source] = await knowledge.source.lock([saved.id]);
    if (!source) {
      throw new Error("Not Found error. Knowledge Source is unavailable");
    }
    if (
      !messageId &&
      (source.title !== title ||
        readKnowledgeUserContext(source.content) !== content)
    ) {
      throw new Error(
        "Conflict error. This request key belongs to another Knowledge Source",
      );
    }
    const profiles = social.profilesToKnowledgeModuleSources;
    const links = await profiles.findWithScopes({
      params: {
        ...criteria({ knowledgeModuleSourceId: source.id }).params,
        limit: 2,
      },
    });
    if (
      source.variant !== "default" ||
      links.length > 1 ||
      links.some(
        (link) =>
          link.profileId !== profileId ||
          (link.storeId && link.storeId !== storeId) ||
          link.variant !== "default" ||
          link.offerId ||
          link.projectId,
      )
    ) {
      throw new Error(
        "Conflict error. Knowledge Source belongs to another scope",
      );
    }
    if (!links.length) {
      await profiles.create({
        data: {
          variant: "default",
          profileId,
          orderIndex,
          knowledgeModuleSourceId: source.id,
        },
      });
    }
    if (messageId) {
      const relations = social.messagesToKnowledgeModuleSources;
      const data = {
        messageId,
        knowledgeModuleSourceId: source.id,
        kind: "origin" as const,
      };
      const [existing] = await relations.find(criteria(data));
      if (!existing) {
        await relations.create({ data });
      }
    }
    return source;
  }

  async index(sourceId: string, knowledge = this.knowledge) {
    const sources = this.subject.modules.knowledge.source;
    await knowledge.indexAuthorizedSource({ sourceId });
    const source = await sources.findById({
      id: sourceId,
    });
    if (!source) {
      throw new Error("Not Found error. Knowledge Source is unavailable");
    }
    if (source.indexedContentHash !== source.contentHash) {
      throw new Error(
        "Conflict error. Knowledge Source changed before its index was published.",
      );
    }
    return { source };
  }
}
