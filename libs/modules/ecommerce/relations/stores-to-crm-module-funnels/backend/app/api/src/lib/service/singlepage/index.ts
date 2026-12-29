import { eq } from "drizzle-orm";
import { createServices as createModule } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import { Service as Reads } from "./reads";
import "reflect-metadata";
import slugify from "slugify";
import { v5 as uuidFromKey } from "uuid";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";

import {
  updatedPage,
  type IFunnelDefinition,
} from "@sps/crm/models/funnel/sdk/model";
import { Table } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import {
  getFunnelBySlugSchema,
  listFunnelsSchema,
  resolveFunnelSchema,
  saveFunnelSchema,
  funnelEditCommandSchema,
  type IStoreFunnel,
  type IListFunnels,
  type IGetFunnelBySlug,
  type IResolveFunnel,
  type ISaveFunnel,
  type TFunnelEditCommand,
} from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import type { Repository } from "../../repository";
@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
  private get reads() {
    return new Reads(this);
  }
  async retainsStore(storeId: string) {
    const links = this.selectProjection(
      "retained_store_funnels",
      undefined,
      true,
    );
    await links.track({
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    const [link] = await this.readQueries
      .select({ id: links.records.id })
      .from(links.records)
      .where(eq(links.records.storeId, storeId))
      .limit(1);
    return Boolean(link);
  }
  records() {
    return new CRUDService<typeof Table.$inferSelect>(
      this.repository,
    ).withAppAssembly(this.appAssembly);
  }

  private owner() {
    return this.repository as Repository;
  }
  private get funnel() {
    return this.modules.crm.funnel;
  }
  private async configurations(rows: Awaited<ReturnType<Reads["candidates"]>>) {
    const scopes = new Map(
      rows.map(({ row, storeId, slug }) => [row.id, { storeId, slug }]),
    );
    const funnels = await this.funnel.configurations(
      rows.map(({ row }) => row),
    );
    return funnels.map((funnel) => ({ ...funnel, ...scopes.get(funnel.id)! }));
  }
  private async scope(
    storeId: string,
    search: { id: string } | { slug: string },
  ) {
    const link = await this.reads.owner(storeId, search);
    if (!link)
      throw new Error("Not Found error. Funnel does not exist in this store");
    return link;
  }
  async get(storeId: string, id: string): Promise<IStoreFunnel> {
    const { slug } = await this.scope(storeId, { id });
    return { ...(await this.funnel.get(id)), storeId, slug };
  }
  async current(storeId: string, id: string) {
    const { slug } = await this.scope(storeId, { id });
    return { ...(await this.funnel.current(id)), storeId, slug };
  }
  async lock(storeId: string, id: string, mode: "share" | "update") {
    await this.scope(storeId, { id });
    return this.funnel.lock(id, mode);
  }
  async getBySlug(input: IGetFunnelBySlug) {
    const { storeId, funnelSlug } = getFunnelBySlugSchema.parse(input);
    const { funnelId, slug } = await this.scope(storeId, { slug: funnelSlug });
    return { ...(await this.funnel.get(funnelId)), storeId, slug };
  }
  async save(
    input: ISaveFunnel,
    validateStageAssignments?: (definition: IFunnelDefinition) => Promise<void>,
    authorize?: () => Promise<void>,
  ) {
    const { storeId, operationKey, ...data } = saveFunnelSchema.parse(input);
    return this.owner().transaction(async () => {
      if (data.funnelId) await this.scope(storeId, { id: data.funnelId });
      else await this.reads.lockStore(storeId);
      // Authorize retries too, before CRM can return a previously saved revision.
      await authorize?.();
      const creationId =
        !data.funnelId && operationKey
          ? uuidFromKey(operationKey, storeId)
          : undefined;
      const row = await this.funnel.save(
        data,
        validateStageAssignments,
        creationId,
      );
      const existing = await this.reads.owner(storeId, { id: row.id });
      if (existing) return { ...row, storeId, slug: existing.slug };
      const base = slugify(row.name, {
        lower: true,
        strict: true,
        locale: "ru",
        trim: true,
      })
        .slice(0, 150)
        .replace(/-+$/, "");
      const { slug } = await this.owner().claim(
        storeId,
        row.id,
        base === "new" ? "new-funnel" : base || "funnel",
      );
      return { ...row, storeId, slug };
    });
  }
  async edit(
    input: TFunnelEditCommand,
    actorId: string,
    options: Parameters<Service["modules"]["crm"]["funnel"]["edit"]>[2] & {
      authorize?: () => Promise<void>;
    } = {},
  ) {
    const command = funnelEditCommandSchema.parse(input);
    const { storeId, funnelId } = command.funnel;
    return this.owner().transaction(async () => {
      const link = await this.reads.owner(storeId, { id: funnelId }, true);
      if (!link)
        throw new Error(
          "Not Found error. This funnel is unavailable in the store",
        );
      const { authorize, ...editOptions } = options;
      await authorize?.();
      // Parse in CRM against its stage command after removing the store scope.
      const { storeId: _scope, ...funnel } = command.funnel;
      const row = await this.funnel.edit(
        { ...command, funnel } as Parameters<
          Service["modules"]["crm"]["funnel"]["edit"]
        >[0],
        actorId,
        editOptions,
      );
      return { ...row, storeId, slug: link.slug };
    });
  }
  storeTaskCount(storeId: string) {
    return this.reads.storeTaskCount(storeId);
  }

  taskScopes(criteria: {
    primaryOnly?: boolean;
    taskIds?: string[];
    storeId?: string;
    funnelId?: string;
  }) {
    return this.reads.taskScopes(criteria);
  }

  async list(input: IListFunnels) {
    const data = listFunnelsSchema.parse(input);
    const { rows, total } = await this.reads.list(data);
    const limit = data.limit ?? 50;
    const page = updatedPage(await this.configurations(rows), limit);
    const nextOffset = (data.offset ?? 0) + page.items.length;
    return {
      ...page,
      total,
      nextOffset: !data.cursor && nextOffset < total ? nextOffset : undefined,
    };
  }

  async resolveFormIntake(formId: string) {
    const candidates = await this.configurations(
      await this.reads.candidatesForForm(formId),
    );
    const matches = candidates.filter((candidate) =>
      this.funnel.runtime(candidate)?.bindings.formIds.includes(formId),
    );
    if (matches.length > 1) {
      throw new Error(
        "Conflict error. Multiple stores or workflows accept this form",
      );
    }
    const match = matches[0];
    if (!match) {
      return undefined;
    }
    const funnel = await this.funnel.runtime(match);
    if (!funnel) {
      return undefined;
    }
    return { funnel, storeId: funnel.storeId };
  }

  async resolve(input: IResolveFunnel) {
    const data = resolveFunnelSchema.parse(input);
    if (data.kind === "individual-service") return null;
    const candidates = (
      await this.configurations(
        await this.reads.candidates(data.storeId, data.kind),
      )
    ).filter(
      (entry) =>
        !entry.definition.maintenanceSourceId && this.funnel.runtime(entry),
    );
    const forms = data.formId
      ? candidates.filter((entry) =>
          entry.bindings.formIds.includes(data.formId!),
        )
      : [];
    const assigned = forms.length
      ? new Set<string>()
      : await this.reads.productAssignments(candidates.map(({ id }) => id));
    const matches = forms.length
      ? forms
      : candidates.filter(
          (entry) => !assigned.has(entry.id) && !entry.bindings.formIds.length,
        );
    if (!matches.length) {
      return null;
    }
    if (matches.length > 1) {
      throw new Error("Conflict error. Multiple funnels match this selection");
    }
    const funnel = await this.funnel.runtime(matches[0]);
    return funnel ?? null;
  }

  async linkTask(funnelId: string, taskId: string) {
    return this.owner().transaction(async () => {
      await this.funnel.lockTask(taskId);
      const owner = await this.find({
        params: {
          filters: {
            and: [{ column: "funnelId", method: "eq", value: funnelId }],
          },
        },
      });
      const [primary] = await this.taskScopes({
        taskIds: [taskId],
        primaryOnly: true,
      });
      if (!owner[0] || (primary && primary.storeId !== owner[0].storeId))
        throw new Error(
          "Validation error. Funnel and task must belong to the same store",
        );
      return this.funnel.linkTask(funnelId, taskId);
    });
  }
  async replaceTaskPrimaryFunnel(
    input: Parameters<
      Service["modules"]["crm"]["funnel"]["replaceTaskPrimaryFunnel"]
    >[0],
  ) {
    const [primary] = await this.taskScopes({
      taskIds: [input.taskId],
      primaryOnly: true,
      funnelId: input.fromId,
    });
    if (!primary)
      throw new Error("Conflict error. The executing funnel has changed");
    if (!(await this.reads.owner(primary.storeId, { id: input.toId })))
      throw new Error(
        "Conflict error. The executing funnel has changed or belongs to another store",
      );
    return this.funnel.replaceTaskPrimaryFunnel(input);
  }
  override async create(): Promise<never> {
    throw new Error("Forbidden error. Use save to create a funnel");
  }

  override async findOrCreate(): Promise<never> {
    throw new Error("Forbidden error. Use save to create a funnel");
  }

  override async update(): Promise<never> {
    throw new Error("Forbidden error. Use funnel commands to change a funnel");
  }

  protected override async beforeLifecycleChange(): Promise<never> {
    throw new Error(
      "Forbidden error. Funnel records are retained for linked tasks",
    );
  }
}
