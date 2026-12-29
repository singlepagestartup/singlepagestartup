import type { IStoreTaskOptions } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    storeId: string,
    includeCatalogue = true,
  ): Promise<IStoreTaskOptions> {
    const { canManageEmployees } = await this.subject.storeAccess.access(
      actorId,
      storeId,
    );
    const [grants, catalogue] = await Promise.all([
      this.subject.storeAccess.grants({ storeId }),
      includeCatalogue
        ? this.subject.storeCatalogue.catalogue(storeId, true)
        : undefined,
    ]);
    const humanWorkers = new Set<string>();
    const agentWorkers = new Set<string>();
    for (const grant of grants) {
      if (this.subject.storeAccess.isWorker(grant.variant)) {
        const workers =
          grant.variant === "crm-agent" ? agentWorkers : humanWorkers;
        workers.add(grant.subjectId);
      }
    }
    const workers = new Set([...humanWorkers, ...agentWorkers]);
    const candidates = await Promise.all(
      [...workers].map(async (id) => {
        if (agentWorkers.has(id)) {
          const agent = await this.subject.storeParticipants.storeAgent(
            storeId,
            id,
          );
          if (agent) {
            return agent;
          }
        }
        if (!humanWorkers.has(id)) {
          return undefined;
        }
        const person = await this.subject.findById({ id });
        if (
          !person ||
          person.variant === "agent" ||
          person.variant === "anonymous"
        ) {
          return undefined;
        }
        return {
          id,
          name: person.slug || id,
          kind: "human" as const,
        };
      }),
    );
    const people = candidates.filter((candidate) => candidate !== undefined);
    const agents = people.filter((person) => person.kind === "ai");
    const [stageModels, employees] = await Promise.all([
      Promise.all(
        agents.map(async ({ id }) => {
          const providers = this.subject.providerConnections;
          const [text, image, decision] = await Promise.all([
            providers.stageModels(storeId, id, "text"),
            providers.stageModels(storeId, id, "image"),
            providers.stageModels(storeId, id, "decision"),
          ]);
          return [id, { text, image, decision }] as const;
        }),
      ),
      canManageEmployees
        ? this.subject.storeEmployees.list(
            storeId,
            agents.map(({ id }) => id),
          )
        : [],
    ]);
    const participants = people.map(({ id, name, kind }) => ({
      id,
      name,
      kind,
    }));
    return {
      participants,
      canManageEmployees,
      employees,
      ...catalogue,
      stageModelsByAssignee: Object.fromEntries(stageModels),
    };
  }
}
