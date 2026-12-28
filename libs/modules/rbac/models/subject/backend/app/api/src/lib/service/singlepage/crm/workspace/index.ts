import { Service as CreateEmployee } from "../../../startup/crm/workspace/create-employee";
import { Service as SetEmployeeWorkWallet } from "../../../startup/crm/workspace/set-employee-work-wallet";
import { Service as OpenEmployeeChat } from "../../../startup/crm/workspace/open-employee-chat";
import { Service as CreateEmployeeThread } from "../../../startup/crm/workspace/create-employee-thread";
import { Service as JoinTaskChat } from "../../../startup/crm/workspace/join-task-chat";
import { Service as OpenOrderWork } from "../../../startup/crm/workspace/open-order-work";
import { Service as AskOffer } from "../../../startup/crm/workspace/ask-offer";
import { Service as AddOffer } from "../../../startup/crm/workspace/add-offer";
import { Service as Fulfill } from "../../../startup/crm/workspace/fulfill";
import { Service as CreateFunnel } from "../../../startup/crm/workspace/create-funnel";
import { Service as SaveFunnelSettings } from "../../../startup/crm/workspace/save-funnel-settings";
import { Service as CreateFunnelStage } from "../../../startup/crm/workspace/create-funnel-stage";
import { Service as UpdateFunnelStage } from "../../../startup/crm/workspace/update-funnel-stage";
import { Service as MoveFunnelStage } from "../../../startup/crm/workspace/move-funnel-stage";
import { Service as DeleteFunnelStage } from "../../../startup/crm/workspace/delete-funnel-stage";
import { Service as Transition } from "../../../startup/crm/workspace/transition";
import { Service as Assign } from "../../../startup/crm/workspace/assign";
import type { IFunnelConfiguration as IFunnel } from "@sps/crm/models/funnel/sdk/model";
import {
  isStoreEmployeeTraining,
  type ITaskWorkflow as ITask,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";

import type {
  ICrmWorkspaceConversation,
  ICrmWorkspaceOrderPage,
  ICrmWorkspaceCustomerQuery,
  ICrmWorkspaceCustomerPage,
  ICrmWorkspaceOrderDetail,
  ICrmWorkspaceOrderQuery,
  ICrmWorkspaceEmployeeDetailQuery,
  ICrmWorkspaceEmployeePage,
  ICrmWorkspaceEmployeeProfile,
  ICrmWorkspaceOptions,
  ICrmWorkspaceOverview,
  ICrmWorkspaceParticipant,
  ICrmWorkspaceOffer,
  ICrmWorkspaceProduct,
  ICrmWorkspaceFunnelBySlugQuery,
  ICrmWorkspaceFunnelQuery,
  ICrmWorkspaceTaskDetail,
  ICrmWorkspaceTaskDetailQuery,
  ICrmWorkspaceTaskQuery,
  ICrmWorkspaceThreadMessage,
  ICrmWorkspaceThreadQuery,
  ICrmWorkspaceInputs,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import {
  orderResultFiles,
  type IOrderWorkView,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { canDiscussCompletedOrder } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IStore } from "@sps/ecommerce/models/store/sdk/model";
import {
  deliveredOrderWorkFile,
  isReleasedOrderFile,
} from "@sps/ecommerce/models/order/sdk/model";
import { getStoreOffersForProduct } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { Service as Subject } from "../../index";
import { criteria } from "../../ecommerce/customer-work/utils";
import { Service as SocialActions } from "../../../startup/social-module/chat/actions";
import { Service as SocialMessages } from "../../../startup/social-module/chat/messages";
import { Service as SocialParticipants } from "../../../startup/social-module/chat/participants";
import { Service as OrderContents } from "../../../startup/crm/workspace/order-contents";
import { Service as Employees } from "../../../startup/crm/workspace/employees";
import { Service as AssignmentCandidates } from "../../../startup/crm/workspace/assignment-candidates";
import { Service as ChatGrants } from "../../../startup/social-module/chat/grants";
import { Service as ChatSettings } from "../../../startup/crm/workspace/chat-settings";

const managerRoles = ["crm-manager", "crm-manager-finance"];
const managerVariants = new Set(["owner", ...managerRoles]);
export function catalogAccess(variants: string[]) {
  const owner = variants.includes("owner");
  return {
    canManageCatalog: owner,
    canReadCosts: owner || variants.includes("crm-manager-finance"),
    canManageTasks: variants.some((variant) => managerVariants.has(variant)),
  };
}

const employeeVariants = [...managerRoles, "crm-worker", "crm-agent"];
const workerVariants = new Set(["owner", ...employeeVariants]);

export class Service {
  constructor(readonly subject: Subject) {}

  get employees() {
    return new Employees(this.subject);
  }

  get chatSettings() {
    return new ChatSettings(this.subject);
  }

  async humanStoreOwnerIds(storeId: string) {
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({ ecommerceModuleStoreId: storeId, variant: "owner" }),
      );
    const ids = [...new Set(grants.map((grant) => grant.subjectId))];
    if (!ids.length) {
      return [];
    }
    const people = await this.subject.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
    return people
      .filter(
        ({ variant }) => !["agent", "anonymous", "hidden"].includes(variant),
      )
      .map(({ id }) => id)
      .sort();
  }

  async taskChatCandidates(storeId: string, assignedAgentId?: string | null) {
    const grants = await this.grants({ storeId });
    const employees = new Map<string, boolean>();
    for (const { subjectId, variant } of grants) {
      if (workerVariants.has(variant)) {
        employees.set(
          subjectId,
          employees.get(subjectId) || variant === "crm-agent",
        );
      }
    }
    const candidates = await Promise.all(
      [...employees].map(async ([subjectId, agent]) => {
        if (
          agent &&
          assignedAgentId !== undefined &&
          subjectId !== assignedAgentId
        )
          return undefined;
        const profileId = agent
          ? (await this.employees.employee(storeId, subjectId))?.profileId
          : (await this.employees.human(subjectId))?.profile?.id;
        if (profileId) {
          return { subjectId, profileId, agent };
        }
        return undefined;
      }),
    );
    return candidates.filter((candidate) => candidate !== undefined);
  }

  private async grants(input: { subjectId?: string; storeId?: string }) {
    const and: {
      column: "subjectId" | "ecommerceModuleStoreId";
      method: "eq";
      value: string;
    }[] = [];
    if (!input.subjectId && !input.storeId)
      throw new Error("Permission error. A workspace scope is required");
    if (input.subjectId) {
      and.push({ column: "subjectId", method: "eq", value: input.subjectId });
    }
    if (input.storeId) {
      and.push({
        column: "ecommerceModuleStoreId",
        method: "eq",
        value: input.storeId,
      });
    }

    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find({
        params: { filters: { and } },
      });
    return grants.filter(
      (row) =>
        (!("subjectId" in input) || row.subjectId === input.subjectId) &&
        (!input.storeId || row.ecommerceModuleStoreId === input.storeId),
    );
  }

  async assertFulfillmentStaff(actorId: string, storeId: string) {
    const grants = await this.grants({ subjectId: actorId, storeId });
    if (
      !grants.some(
        ({ variant }) =>
          variant === "crm-worker" || managerVariants.has(variant),
      )
    ) {
      throw new Error(
        "Permission error. Store staff access required to record fulfillment",
      );
    }
  }

  async access(actorId: string, storeId: string) {
    const access = await this.taskAccess(actorId, storeId);
    if (!access.canManageTasks) {
      throw new Error("Permission error. Store CRM access is required");
    }
    return access;
  }

  async hasHandoffManager(storeId: string, customerId: string) {
    const grants = await this.grants({ storeId });
    const ids = new Set(
      grants
        .filter(
          ({ ecommerceModuleStoreId, subjectId, variant }) =>
            ecommerceModuleStoreId === storeId &&
            subjectId !== customerId &&
            managerVariants.has(variant),
        )
        .map(({ subjectId }) => subjectId),
    );
    const managers = await Promise.all(
      [...ids].map((id) => this.subject.findById({ id })),
    );
    return managers.some(
      (manager) =>
        manager &&
        manager.variant !== "agent" &&
        manager.variant !== "anonymous",
    );
  }

  async stores(actorId: string, storeSlug?: string, tasks?: boolean) {
    const storeService = this.subject.modules.ecommerce.store;
    let exactStore: IStore | undefined;
    if (storeSlug !== undefined) {
      [exactStore] = await storeService.find({
        params: {
          limit: 1,
          filters: {
            and: [{ column: "slug", method: "eq", value: storeSlug }],
          },
        },
      });
      if (!exactStore) {
        return [];
      }
    }

    const grants = await this.grants({
      subjectId: actorId,
      storeId: exactStore?.id,
    });
    const storeIds = [
      ...new Set(
        grants
          .filter((grant) => managerVariants.has(grant.variant))
          .map((grant) => grant.ecommerceModuleStoreId),
      ),
    ];
    const assignedWorker =
      tasks &&
      exactStore &&
      grants.some(({ variant }) => variant === "crm-worker");
    if (!storeIds.length && !assignedWorker) {
      return [];
    }

    let stores: IStore[];
    if (exactStore) {
      stores = [exactStore];
    } else {
      const grantedStores = await storeService.find({
        params: {
          filters: {
            and: [{ column: "id", method: "inArray", value: storeIds }],
          },
        },
      });
      const byId = new Map(grantedStores.map((store) => [store.id, store]));
      stores = storeIds.flatMap((id) => byId.get(id) ?? []);
    }
    const rows = stores.map((store) => {
      const storeGrants = grants.filter(
        ({ ecommerceModuleStoreId }) => ecommerceModuleStoreId === store.id,
      );
      const variants = [
        ...new Set(storeGrants.map(({ variant }) => variant)),
      ].sort();
      return {
        id: store.id,
        title: store.title?.ru || store.title?.en || store.adminTitle,
        slug: store.slug,
        variants,
      };
    });
    if (exactStore || !rows.length) {
      return rows;
    }
    const ids = rows.map(({ id }) => id);
    const costVisibleIds = rows
      .filter(
        ({ variants }) =>
          variants.includes("owner") ||
          variants.includes("crm-manager-finance"),
      )
      .map(({ id }) => id);
    const [products, employees] = await Promise.all([
      this.subject.catalogRead.storeProductCounts(ids, costVisibleIds),
      this.subject.catalogRead.storeEmployeeCounts(ids, employeeVariants),
    ]);
    const productCounts = new Map(
      products.map(({ storeId, count }) => [storeId, count]),
    );
    const employeeCounts = new Map(
      employees.map(({ storeId, count }) => [storeId, count]),
    );
    return rows.map((row) => ({
      ...row,
      productCount: productCounts.get(row.id) ?? 0,
      employeeCount: employeeCounts.get(row.id) ?? 0,
    }));
  }

  async overview(
    actorId: string,
    storeId: string,
  ): Promise<ICrmWorkspaceOverview> {
    const { canReadCosts } = await this.access(actorId, storeId);
    const [products, orderCount, taskCount] = await Promise.all([
      this.subject.catalogRead.storeProductCounts(
        [storeId],
        canReadCosts ? [storeId] : [],
      ),
      this.subject.storeOrdersRead.storeOrderCount(storeId),
      this.subject.modules.ecommerce.storesToCrmModuleFunnels.storeTaskCount(
        storeId,
      ),
    ]);
    return { productCount: products[0]?.count ?? 0, orderCount, taskCount };
  }

  async orders(
    actorId: string,
    input: {
      storeId: string;
      offset: number;
      limit: number;
      search?: string;
      customerId?: string;
    },
  ): Promise<ICrmWorkspaceOrderPage> {
    const { canReadCosts } = await this.access(actorId, input.storeId);
    const { items, total } =
      await this.subject.storeOrdersRead.storeOrders(input);
    let summaries: Awaited<ReturnType<OrderContents["summaries"]>> | undefined;
    if (input.customerId) {
      summaries = await new OrderContents(this.subject).summaries(
        input.storeId,
        items,
        canReadCosts,
      );
    }
    return {
      items: items.map(({ id, status, createdAt }) => ({
        id,
        status,
        createdAt: createdAt.toISOString(),
        ...summaries?.get(id),
      })),
      total,
      nextOffset:
        input.offset + input.limit < total
          ? input.offset + input.limit
          : undefined,
    };
  }

  async storeOrderAccess(actorId: string, storeId: string, orderId: string) {
    const { canReadCosts } = await this.access(actorId, storeId);
    const order = await this.subject.storeOrdersRead.storeOrder(
      storeId,
      orderId,
    );
    if (!order) {
      throw new Error("Not Found error. Order not found in this store");
    }
    return { order, canReadCosts };
  }

  async order(
    actorId: string,
    { storeId, orderId }: ICrmWorkspaceOrderQuery,
  ): Promise<ICrmWorkspaceOrderDetail> {
    const { order, canReadCosts } = await this.storeOrderAccess(
      actorId,
      storeId,
      orderId,
    );
    const [contents, ownership, linkedTasks] = await Promise.all([
      new OrderContents(this.subject).read(storeId, orderId, canReadCosts),
      this.subject.module.subjectsToEcommerceModuleOrders.find(
        criteria({ ecommerceModuleOrderId: orderId }),
      ),
      this.subject.modules.crm.task.find(criteria({ storeId, orderId })),
    ]);
    const tasks = await this.taskRows(
      linkedTasks.filter((task) => !isStoreEmployeeTraining(task.openingKey)),
    );
    const customerIds = new Set(
      ownership.length
        ? ownership.map(({ subjectId }) => subjectId)
        : tasks.map(({ customerId }) => customerId),
    );
    const customers = await Promise.all(
      Array.from(customerIds, async (subjectId) => {
        const [link] =
          await this.subject.module.subjectsToSocialModuleProfiles.find(
            criteria({ subjectId, variant: "default" }),
          );
        const profile =
          link &&
          (await this.subject.modules.social.profile.findById({
            id: link.socialModuleProfileId,
          }));
        const task = tasks.find((task) => task.customerId === subjectId);
        const name =
          task?.customerName ||
          (await this.subject.findById({ id: subjectId }))?.slug ||
          subjectId;
        return {
          subjectId,
          name,
          profile: profile
            ? {
                slug: profile.slug,
                title: profile.title,
                subtitle: profile.subtitle,
              }
            : undefined,
        };
      }),
    );
    return {
      ...order,
      ...contents,
      createdAt: order.createdAt.toISOString(),
      customers,
      tasks: tasks.map(({ id, label }) => ({ id, label })),
    };
  }

  async customers(
    actorId: string,
    input: { storeId: string; offset: number; limit: number; search?: string },
  ): Promise<ICrmWorkspaceCustomerPage> {
    await this.access(actorId, input.storeId);
    return this.subject.storeOrdersRead.storeCustomers(input);
  }

  async customer(actorId: string, input: ICrmWorkspaceCustomerQuery) {
    await this.access(actorId, input.storeId);
    const { items } = await this.subject.storeOrdersRead.storeCustomers({
      ...input,
      offset: 0,
      limit: 1,
    });
    if (!items.length) {
      throw new Error("Not Found error. Customer not found in this store");
    }
    return items[0];
  }

  async employeeList(
    actorId: string,
    input: { storeId: string; offset: number; limit: number; search?: string },
  ): Promise<ICrmWorkspaceEmployeePage> {
    await this.access(actorId, input.storeId);
    return this.subject.catalogRead.storeEmployees({
      ...input,
      employeeVariants,
    });
  }

  async employeeDetail(
    actorId: string,
    { storeId, subjectId }: ICrmWorkspaceEmployeeDetailQuery,
  ): Promise<ICrmWorkspaceEmployeeProfile> {
    const { canManageTasks } = await this.taskAccess(actorId, storeId);
    if (!canManageTasks && actorId !== subjectId) {
      throw new Error("Permission error. Store employee access is required");
    }
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.findWithCustomers(
        criteria({ subjectId, ecommerceModuleStoreId: storeId }),
      );
    if (grants.some(({ variant }) => variant === "crm-agent")) {
      const employee = await this.storeAgent(storeId, subjectId);
      if (employee) {
        const canManage = await this.employees.canManage(actorId, storeId);
        const managed =
          canManage && (await this.employees.employee(storeId, subjectId));
        const training = managed
          ? await this.employees.currentChat(actorId, storeId, subjectId)
          : undefined;
        const owner =
          managed &&
          (await this.grants({ storeId, subjectId: actorId })).some(
            (row) => row.variant === "owner",
          );
        const workPayout = owner
          ? await this.subject.workPayment.agentPayoutOptions(
              storeId,
              subjectId,
            )
          : undefined;
        return {
          id: employee.id,
          name: employee.name,
          kind: "ai",
          ...(workPayout && { workPayout }),
          canTrain: Boolean(managed),
          ...(training && { training }),
        };
      }
    }
    if (grants.some(({ variant }) => workerVariants.has(variant))) {
      const employee = await this.employees.human(subjectId);
      if (employee) {
        return {
          id: subjectId,
          name: employee.name,
          kind: "human",
          canTrain: false,
        };
      }
    }
    const assistant = grants.find(({ variant }) => variant === "assistant");
    if (assistant?.customerSubjectId) {
      const assigned = await this.subject.modules.crm.task.list({
        storeId,
        assigneeId: subjectId,
        customerId: assistant.customerSubjectId,
        limit: 1,
      });
      if (assigned.items.length) {
        return {
          id: subjectId,
          name: "Личный ассистент",
          kind: "ai",
          canTrain: false,
        };
      }
    }
    throw new Error("Not Found error. Store employee is unavailable");
  }

  async options(
    actorId: string,
    storeId: string,
    includeCatalogue = true,
  ): Promise<ICrmWorkspaceOptions> {
    const { canManageEmployees } = await this.access(actorId, storeId);
    const [grants, catalogue] = await Promise.all([
      this.grants({ storeId }),
      includeCatalogue ? this.catalogue(storeId, true) : undefined,
    ]);
    const humanWorkers = new Set<string>();
    const agentWorkers = new Set<string>();
    for (const grant of grants) {
      if (workerVariants.has(grant.variant)) {
        const workers =
          grant.variant === "crm-agent" ? agentWorkers : humanWorkers;
        workers.add(grant.subjectId);
      }
    }
    const workers = new Set([...humanWorkers, ...agentWorkers]);
    const candidates = await Promise.all(
      [...workers].map(async (id) => {
        if (agentWorkers.has(id)) {
          const agent = await this.storeAgent(storeId, id);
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
        ? this.employees.list(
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

  private async catalogue(storeId: string, includeHidden: boolean) {
    const ecommerce = this.subject.modules.ecommerce;
    const variants = includeHidden ? ["default", "hidden"] : ["default"];
    const offers = await ecommerce.storesToProducts.find({
      params: {
        filters: {
          and: [
            { column: "storeId", method: "eq", value: storeId },
            { column: "variant", method: "inArray", value: variants },
          ],
        },
      },
    });
    const offersByProduct = new Map<string, typeof offers>();
    for (const offer of offers) {
      const productOffers = offersByProduct.get(offer.productId) ?? [];
      productOffers.push(offer);
      offersByProduct.set(offer.productId, productOffers);
    }
    const productIds = [...offersByProduct.keys()];
    const products = productIds.length
      ? await ecommerce.product.find({
          params: {
            filters: {
              and: [
                { column: "id", method: "inArray", value: productIds },
                { column: "variant", method: "eq", value: "default" },
              ],
            },
          },
        })
      : [];
    const workspaceOffers: ICrmWorkspaceOffer[] = [];
    const selectableProducts: ICrmWorkspaceProduct[] = [];
    for (const product of products) {
      const title =
        product.title?.ru || product.title?.en || product.adminTitle;
      const productOffers = offersByProduct.get(product.id) ?? [];
      if (
        productOffers.some(
          ({ settings }) => settings?.closedForNewOrders !== true,
        )
      ) {
        selectableProducts.push({ id: product.id, title });
      }
      const eligible = getStoreOffersForProduct({
        offers: productOffers,
        product,
        storeId,
      });
      for (const offer of eligible) {
        workspaceOffers.push({
          id: offer.id,
          productId: product.id,
          title,
          kind: product.kind === "service" ? "service" : "physical",
          workPaymentMode:
            product.type === "one_off"
              ? offer.settings?.workPaymentMode
              : undefined,
        });
      }
    }
    return { offers: workspaceOffers, products: selectableProducts };
  }

  private async storeAgent(storeId: string, subjectId: string) {
    const grants = await this.grants({ subjectId });
    if (
      !grants.some(
        (grant) =>
          grant.variant === "crm-agent" &&
          grant.ecommerceModuleStoreId === storeId,
      ) ||
      grants.some(({ variant }) => variant === "assistant")
    ) {
      return undefined;
    }
    const agent = await this.subject.findById({ id: subjectId });
    if (agent?.variant !== "agent") {
      return undefined;
    }
    const profile = await this.employees.agentProfile(subjectId);
    const name = profile ? this.employees.name(profile) : agent.slug;
    return {
      id: subjectId,
      name,
      kind: "ai" as const,
      profileId: profile?.id,
      profile,
    };
  }

  async funnels(actorId: string, input: ICrmWorkspaceFunnelQuery) {
    await this.access(actorId, input.storeId);
    return this.subject.modules.ecommerce.storesToCrmModuleFunnels.list(input);
  }

  async productFunnels(
    actorId: string,
    input: { storeId: string; productId: string },
  ) {
    await this.access(actorId, input.storeId);
    const modules = this.subject.modules;
    const id =
      await modules.ecommerce.storesToProductsToCrmModuleFunnels.forProduct(
        input,
      );
    if (!id) return [];
    const funnel = await modules.ecommerce.storesToCrmModuleFunnels.get(
      input.storeId,
      id,
    );
    return [{ id: funnel.id, slug: funnel.slug, title: funnel.name }];
  }

  async funnel(actorId: string, input: ICrmWorkspaceFunnelBySlugQuery) {
    await this.access(actorId, input.storeId);
    return this.subject.modules.ecommerce.storesToCrmModuleFunnels.getBySlug(
      input,
    );
  }

  async taskRows(tasks: ITask[], knownChatId?: string | null) {
    const subjectIds = new Set<string>();
    const humanAssignees = new Set<string>();
    const aiAssignees = new Map<string, string>();
    const productIds = new Set<string>();
    for (const task of tasks) {
      subjectIds.add(task.customerId);
      if (task.assigneeId) {
        if (task.assigneeKind === "ai") {
          aiAssignees.set(task.assigneeId, task.storeId);
        } else {
          humanAssignees.add(task.assigneeId);
          subjectIds.add(task.assigneeId);
        }
      }
      if (task.productId) {
        productIds.add(task.productId);
      }
    }

    const [people, agents, products, customers] = await Promise.all([
      Promise.all(
        [...subjectIds].map(async (id) => {
          if (humanAssignees.has(id)) {
            const employee = await this.employees.human(id);
            return [
              id,
              { name: employee?.name, profileId: employee?.profile?.id },
            ] as const;
          }
          const person = await this.subject.findById({ id });
          return [id, { name: person?.slug, profileId: undefined }] as const;
        }),
      ),
      Promise.all(
        [...aiAssignees].map(async ([id, storeId]) => {
          const worker = await this.storeAgent(storeId, id);
          return [
            id,
            {
              name: worker?.name ?? "Личный ассистент",
              profileId: worker?.profileId,
            },
          ] as const;
        }),
      ),
      Promise.all(
        [...productIds].map(async (id) => {
          const product = await this.subject.modules.ecommerce.product.findById(
            { id },
          );
          return [
            id,
            product?.title?.ru || product?.title?.en || product?.adminTitle,
          ] as const;
        }),
      ),
      Promise.all(
        tasks.map(async (task) => {
          const name = await this.subject.customerWork.workspaceCustomerName(
            task,
            knownChatId,
          );
          return [task.id, name] as const;
        }),
      ),
    ]);
    const names = new Map(people);
    const agentNames = new Map(agents);
    const profileIds = new Set(
      [...people, ...agents].flatMap(([, person]) =>
        person.profileId ? [person.profileId] : [],
      ),
    );
    const profiles = await Promise.all(
      [...profileIds].map((id) =>
        this.subject.modules.social.profile.profilePresentation({ id }),
      ),
    );
    const assigneeProfiles = new Map(
      profiles.flatMap((profile) =>
        profile
          ? [
              [
                profile.id,
                {
                  id: profile.id,
                  title: profile.title,
                  avatar: profile.avatar,
                },
              ] as const,
            ]
          : [],
      ),
    );
    const productTitles = new Map(products);
    const customerNames = new Map(customers);

    return tasks.map(({ publicationId: _publicationId, ...task }) => {
      const assigneeNames = task.assigneeKind === "ai" ? agentNames : names;
      const assignee = task.assigneeId
        ? assigneeNames.get(task.assigneeId)
        : undefined;
      return {
        ...task,
        label:
          (task.productId && productTitles.get(task.productId)) ||
          `Задача ${task.id.slice(0, 8)}`,
        customerName:
          customerNames.get(task.id) ||
          names.get(task.customerId)?.name ||
          task.customerId,
        assigneeName: assignee?.name,
        assigneeProfile: assignee?.profileId
          ? assigneeProfiles.get(assignee.profileId)
          : undefined,
      };
    });
  }

  async taskAccess(actorId: string, storeId: string) {
    const grants = await this.grants({ subjectId: actorId, storeId });
    const canManageTasks = grants.some(({ variant }) =>
      managerVariants.has(variant),
    );
    const { canReadCosts } = catalogAccess(grants.map((row) => row.variant));
    if (
      !canManageTasks &&
      !grants.some(({ variant }) => variant === "crm-worker")
    ) {
      throw new Error("Permission error. Store CRM access is required");
    }
    const canManageEmployees = grants.some(
      ({ variant }) => variant === "owner",
    );
    return { canManageTasks, canReadCosts, canManageEmployees };
  }

  async serviceChatManager(
    actorId: string,
    task: Pick<ITask, "storeId" | "customerId">,
  ): Promise<boolean> {
    return Boolean(await this.serviceChatMembership(actorId, task));
  }

  async serviceChatMembership(
    actorId: string,
    task: Pick<ITask, "storeId" | "customerId">,
  ) {
    if (actorId === task.customerId) return undefined;
    const [subject, grants] = await Promise.all([
      this.subject.findById({ id: actorId }),
      this.grants({ subjectId: actorId, storeId: task.storeId }),
    ]);
    if (!subject || ["agent", "anonymous", "hidden"].includes(subject.variant))
      return undefined;
    const grant = grants.find(
      ({ variant, subjectId, ecommerceModuleStoreId }) =>
        managerVariants.has(variant) &&
        subjectId === actorId &&
        ecommerceModuleStoreId === task.storeId,
    );
    return grant && { variant: grant.variant };
  }

  async canSendTaskChat(
    actorId: string,
    task: ITask,
    canManageTasks: boolean,
    kind?: IFunnel["kind"],
  ) {
    if (canDiscussCompletedOrder(task)) return false;
    const funnelKind =
      kind ??
      (
        await this.subject.modules.crm.task.getFunnel({
          storeId: task.storeId,
          taskId: task.id,
        })
      ).kind;
    if (funnelKind === "individual-service") {
      return (
        task.status !== "closed" &&
        task.assigneeKind === "human" &&
        task.assigneeId === actorId &&
        this.serviceChatManager(actorId, task)
      );
    }
    return canManageTasks || task.status !== "closed";
  }

  async isStoreOwner(actorId: string, storeId: string) {
    return this.employees.canManage(actorId, storeId);
  }

  async canParticipateInChat(actorId: string, task: ITask, chatId: string) {
    if (isStoreEmployeeTraining(task.openingKey)) {
      return false;
    }
    const grants = await this.grants({
      subjectId: actorId,
      storeId: task.storeId,
    });
    if (grants.some(({ variant }) => managerVariants.has(variant))) {
      return true;
    }
    if (!grants.some(({ variant }) => variant === "crm-worker")) {
      return false;
    }
    if (task.assigneeKind === "human" && task.assigneeId === actorId) {
      return true;
    }
    const [profiles, members] = await Promise.all([
      this.subject.module.subjectsToSocialModuleProfiles.find(
        criteria({ subjectId: actorId, variant: "default" }),
      ),
      this.subject.modules.social.profilesToChats.find(
        criteria({ chatId, variant: "participant" }),
      ),
    ]);
    return profiles.some(({ socialModuleProfileId }) =>
      members.some(({ profileId }) => profileId === socialModuleProfileId),
    );
  }

  async attachTaskParticipants(
    actorId: string,
    task: ITask,
    participantIds: string[],
  ) {
    return this.subject.modules.crm.task.withTask(
      { storeId: task.storeId, taskId: task.id },
      async (locked) => {
        const canManageTasks = await this.checkParticipants(
          actorId,
          locked.storeId,
          participantIds,
        );
        if (actorId !== locked.customerId) {
          await this.assertTaskAccess(locked, actorId, canManageTasks);
        }
        const channel = await this.subject.customerWork.ensureWorkspaceChannel(
          actorId,
          locked,
        );
        if (
          participantIds.some((id) => id !== actorId) &&
          (!(await this.isStoreOwner(actorId, locked.storeId)) ||
            (await this.chatSettings.sharedCustomerThread(
              locked,
              channel.chatId,
            )))
        ) {
          await this.subject.chatOwnership.assertOwner(actorId, channel.chatId);
        }
        const relation = this.subject.modules.social.profilesToChats;
        const funnel = participantIds.length
          ? await this.subject.modules.crm.task.getFunnel({
              storeId: task.storeId,
              taskId: task.id,
            })
          : undefined;
        const people = participantIds.length
          ? (await this.options(actorId, locked.storeId)).participants
          : [];
        for (const id of new Set([actorId, ...participantIds])) {
          const person = people.find((candidate) => candidate.id === id);
          if (
            id !== actorId &&
            (!person ||
              (person.kind === "ai" &&
                funnel?.kind === "individual-service" &&
                id !== locked.assignedAgentId))
          ) {
            throw new Error(
              "Validation error. Choose an employee of this store",
            );
          }
          const profileId =
            person?.kind === "ai"
              ? (await this.storeAgent(locked.storeId, id))?.profileId
              : await this.employees.ensureActorProfile(id);
          if (!profileId) {
            throw new Error("Conflict error. The employee has no profile");
          }
          const [member] = await relation.find(
            criteria({ chatId: channel.chatId, profileId }),
          );
          if (!member) {
            await relation.create({
              data: {
                chatId: channel.chatId,
                profileId,
                variant: participantIds.includes(id)
                  ? "participant"
                  : "default",
              },
            });
            await new ChatGrants(this.subject).grantScoped(id, channel.chatId);
          } else if (
            participantIds.includes(id) &&
            member.variant !== "participant"
          ) {
            await relation.update({
              id: member.id,
              data: { variant: "participant" },
            });
            await new ChatGrants(this.subject).grantScoped(id, channel.chatId);
          }
        }
        return {
          id: locked.id,
          chatId: channel.chatId,
          threadId: channel.threadId,
        };
      },
    );
  }

  async assertTaskAccess(
    task: ITask,
    actorId: string,
    canManageTasks: boolean,
  ) {
    this.assertWorkspaceTask(task);
    if (
      canManageTasks ||
      (task.assigneeId === actorId && task.assigneeKind === "human")
    ) {
      return;
    }
    const channel = await this.subject.customerWork.workspaceChannel(task);
    if (
      channel &&
      (await this.canParticipateInChat(actorId, task, channel.chatId))
    ) {
      return;
    }
    throw new Error("Not Found error. CRM task is unavailable");
  }

  async intake(actorId: string, storeId: string) {
    await this.taskAccess(actorId, storeId);
    const { offers } = await this.catalogue(storeId, false);
    return offers;
  }

  async tasks(actorId: string, input: ICrmWorkspaceTaskQuery) {
    const { includeStageNames, ...filters } = input;
    const { canManageTasks } = await this.taskAccess(actorId, input.storeId);
    const visible = canManageTasks
      ? undefined
      : await this.subject.workspaceRead.workspaceStaffTaskIds(actorId);
    const page = await this.subject.modules.crm.task.list(filters, visible);
    const scoped = page.items;
    const [rows, stages] = await Promise.all([
      this.taskRows(scoped),
      includeStageNames ? this.stageNames(input.storeId, scoped) : undefined,
    ]);
    const items = stages
      ? rows.map((task) => ({
          ...task,
          stageName: stages.get(task.funnelId)?.get(task.stageId),
        }))
      : rows;
    return { items, nextCursor: page.nextCursor };
  }

  private async stageNames(storeId: string, tasks: ITask[]) {
    const funnelIds = new Set(tasks.map(({ funnelId }) => funnelId));
    const entries = await Promise.all(
      [...funnelIds].map(async (funnelId) => {
        const funnel =
          await this.subject.modules.ecommerce.storesToCrmModuleFunnels.current(
            storeId,
            funnelId,
          );
        const stages = new Map(
          funnel.definition.stages.map(({ id, name }) => [id, name]),
        );
        return [funnelId, stages] as const;
      }),
    );
    return new Map(entries);
  }

  async detail(actorId: string, input: ICrmWorkspaceTaskDetailQuery) {
    const { canReadCosts, canManageTasks } = await this.taskAccess(
      actorId,
      input.storeId,
    );
    const tasks = this.subject.modules.crm.task;
    const task = await tasks.get(input);
    await this.assertTaskAccess(task, actorId, canManageTasks);
    const [
      funnel,
      history,
      channel,
      stageStates,
      visitedStageIds,
      awaitingManager,
    ] = await Promise.all([
      tasks.getFunnel(input),
      tasks.history(input),
      this.subject.customerWork.workspaceChannel(task),
      this.subject.modules.crm.tasksToStages.stageStates(task.id),
      this.subject.modules.crm.tasksToStages.visitedStageIds(
        task.id,
        task.revision,
      ),
      this.subject.customerWork.isAwaitingManager(task),
    ]);
    const [shown] = await this.taskRows([task], channel?.chatId ?? null);
    let order: ICrmWorkspaceTaskDetail["order"];
    if (task.orderId) {
      const entity = await this.subject.modules.ecommerce.order.findById({
        id: task.orderId,
      });
      if (entity) {
        order = { id: entity.id, status: entity.status, paymentStatus: null };
        const work = await this.taskOrderWork(task);
        if (work?.paid) {
          order.paymentStatus = "paid";
        }
        if (work?.kind === "individual-service") {
          order.workState = work.state;
          order.originalDelivered = Boolean(deliveredOrderWorkFile(work));
        }
        if (work?.kind === "physical-order") {
          order.fulfillment = {
            state: work.state,
            trackingNumber: work.fulfillment.find(
              (event) => event.stage === "in-transit",
            )?.trackingNumber,
            canFulfill:
              task.assigneeId === actorId &&
              task.assigneeKind === "human" &&
              Boolean(work.paid),
          };
        }
      }
    }
    let thread: ICrmWorkspaceTaskDetail["thread"];
    if (channel) {
      const [profile] =
        await this.subject.module.subjectsToSocialModuleProfiles.find(
          criteria({ subjectId: actorId, variant: "default" }),
        );
      thread = {
        id: channel.threadId,
        title: channel.title || "Обсуждение задачи",
        chatId: channel.chatId,
        canSend: await this.canSendTaskChat(
          actorId,
          task,
          canManageTasks,
          funnel.kind,
        ),
        actorProfileId:
          profile &&
          (
            await this.subject.modules.social.profilesToChats.find(
              criteria({
                chatId: channel.chatId,
                profileId: profile.socialModuleProfileId,
              }),
            )
          ).length
            ? profile.socialModuleProfileId
            : undefined,
      };
    }
    const assignmentCandidates = canManageTasks
      ? await this.assignmentCandidates(actorId, task, channel, funnel.kind)
      : undefined;
    let costs:
      | {
          id: string;
          title: string;
          status: string;
          amount: string;
          transfer?: string;
        }[]
      | undefined;
    if (canReadCosts) {
      const { items: receipts } =
        await this.subject.module.subjectsToBillingModuleTransactions.history(
          input.storeId,
          undefined,
          input.taskId,
        );
      const currencies = new Map(
        await Promise.all(
          [...new Set(receipts.map((receipt) => receipt.currencyId))].map(
            async (id) => {
              const currency =
                await this.subject.modules.billing.currency.findById({ id });
              return [id, currency?.symbol || currency?.title || id] as const;
            },
          ),
        ),
      );
      const states = {
        held: "Зарезервировано",
        released: "Возвращено",
        settled: "Рассчитано",
        posted: "Проведено",
      };
      costs = receipts.map((receipt) => ({
        id: receipt.id,
        title: receipt.kind === "transfer" ? "Перевод" : "Резерв средств",
        status: states[receipt.state],
        amount: `${receipt.amount} ${currencies.get(receipt.currencyId)}`,
        transfer:
          receipt.kind === "transfer"
            ? `${receipt.senderWalletId} → ${receipt.recipientWalletId}`
            : undefined,
      }));
    }
    return {
      task: shown,
      funnel,
      stageStates,
      visitedStageIds,
      awaitingManager,
      history: {
        ...history,
        items: history.items.map(({ detail, ...event }) => {
          const { publicationId: _publicationId, ...shown } = detail;
          if (event.kind === "migrated") {
            return { ...event, detail: { ...shown, reason: undefined } };
          }
          return { ...event, detail: shown };
        }),
      },
      order,
      thread,
      assignmentCandidates,
      costs,
      canManageTasks,
    };
  }

  async assignmentCandidates(
    actorId: string,
    task: ITask,
    channel: Awaited<ReturnType<Subject["customerWork"]["workspaceChannel"]>>,
    kind: IFunnel["kind"],
  ) {
    if (kind === "individual-service") {
      if (
        !(await this.serviceChatManager(actorId, task)) ||
        (task.assigneeKind === "human" && task.assigneeId !== actorId)
      )
        return [];
      const [manager, agent] = await Promise.all([
        this.employees.human(actorId),
        task.assignedAgentId
          ? this.employees.employee(task.storeId, task.assignedAgentId)
          : undefined,
      ]);
      if (!manager || !task.assignedAgentId) return [];
      return [
        {
          id: actorId,
          kind: "human" as const,
          name: manager.name,
          profileId: manager.profile?.id,
        },
        ...(agent ? [{ ...agent, kind: "ai" as const }] : []),
      ];
    }
    let candidates: ICrmWorkspaceParticipant[];
    if (channel) {
      candidates = await new AssignmentCandidates(this.subject).read(
        task,
        channel,
      );
    } else {
      if (task.status === "closed") {
        return [];
      }
      const links =
        await this.subject.modules.social.chatsToCrmModuleTasks.find(
          criteria({ crmModuleTaskId: task.id }),
        );
      if (links.length) {
        return [];
      }
      candidates = (await this.options(actorId, task.storeId)).participants;
    }
    if (!task.productId && !task.offerId) {
      return candidates;
    }
    const expert = await this.subject.customerWork.productAgent.resolve(task);
    const people = candidates.filter((item) => item.kind === "human");
    if (expert) {
      people.push({ ...expert, kind: "ai" });
    }
    return people;
  }

  private async assertThread(task: ITask, scope: ICrmWorkspaceThreadQuery) {
    const channel = await this.subject.customerWork.workspaceChannel(task);
    if (channel?.chatId !== scope.chatId) {
      throw new Error("Not Found error. The task conversation is unavailable");
    }
    if (channel.threadId === scope.threadId) {
      return channel;
    }
    const { social } = this.subject.modules;
    const link = await social.chatsToCrmModuleTasks.forThread(scope.threadId);
    if (link?.crmModuleTaskId === task.id && link.chatId === scope.chatId) {
      const thread = await social.thread.findById({ id: scope.threadId });
      if (thread) {
        return { ...link, title: thread.title };
      }
    }
    throw new Error("Not Found error. The task conversation is unavailable");
  }

  private async conversationTask(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
  ) {
    const { canManageTasks } = await this.taskAccess(actorId, scope.storeId);
    const task = await this.subject.modules.crm.task.get(scope);
    await this.assertTaskAccess(task, actorId, canManageTasks);
    const channel = await this.assertThread(task, scope);
    if (
      !(await this.isStoreOwner(actorId, task.storeId)) &&
      !(await new ChatGrants(this.subject).canReadScoped(actorId, scope.chatId))
    ) {
      throw new Error("Not Found error. The task conversation is unavailable");
    }
    return { task, channel };
  }

  private async taskOrderWork(task: ITask) {
    if (!task.orderId) {
      return null;
    }
    const work = await this.subject.modules.ecommerce.order.work.findByOrder(
      task.orderId,
    );
    if (
      work?.storeId !== task.storeId ||
      work.taskId !== task.id ||
      work.customerId !== task.customerId ||
      work.orderId !== task.orderId
    ) {
      return null;
    }
    return work;
  }

  private async conversationMessages(
    subjectId: string,
    scope: ICrmWorkspaceThreadQuery,
  ) {
    const { social } = this.subject.modules;
    const links = await social.threadsToMessages.find(
      criteria({ threadId: scope.threadId }),
    );
    if (!links.length) {
      return [];
    }
    const chatMessages = await social.chatsToMessages.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: scope.chatId },
            {
              column: "messageId",
              method: "inArray",
              value: links.map(({ messageId }) => messageId),
            },
          ],
        },
      },
    });
    if (!chatMessages.length) {
      return [];
    }
    const messages = await social.message.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: chatMessages.map(({ messageId }) => messageId),
            },
          ],
        },
        orderBy: {
          and: [
            { column: "createdAt", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    return new SocialMessages(this.subject).enrich(messages, {
      subjectId,
      chatId: scope.chatId,
      threadId: scope.threadId,
    });
  }

  private async conversationActions(scope: ICrmWorkspaceThreadQuery) {
    const { social } = this.subject.modules;
    const links = await social.threadsToActions.find(
      criteria({ threadId: scope.threadId }),
    );
    if (!links.length) {
      return [];
    }
    const chatActions = await social.chatsToActions.find({
      params: {
        filters: {
          and: [
            { column: "chatId", method: "eq", value: scope.chatId },
            {
              column: "actionId",
              method: "inArray",
              value: links.map(({ actionId }) => actionId),
            },
          ],
        },
      },
    });
    if (!chatActions.length) {
      return [];
    }
    const actions = await social.action.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: chatActions.map(({ actionId }) => actionId),
            },
          ],
        },
      },
    });
    return new SocialActions(this.subject).enrich(actions);
  }

  async thread(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
  ): Promise<ICrmWorkspaceConversation> {
    const { task, channel } = await this.conversationTask(actorId, scope);
    const [messages, actions, participants, work] = await Promise.all([
      this.conversationMessages(actorId, scope),
      this.conversationActions(scope),
      new SocialParticipants(this.subject).execute({
        socialModuleChatId: scope.chatId,
      }),
      this.taskOrderWork(task),
    ]);
    let visibleParticipants = participants;
    if (
      actorId !== task.customerId &&
      (await this.chatSettings.sharedCustomerThread(task, scope.chatId))
    ) {
      const customerAndAssignee = await this.chatSettings.protectedProfiles(
        task,
        scope.chatId,
      );
      const authors = new Set([
        ...customerAndAssignee,
        ...messages.flatMap(({ authorProfileIds }) => authorProfileIds ?? []),
      ]);
      visibleParticipants = participants.filter(({ id }) => authors.has(id));
    }
    let order: IOrderWorkView | null = null;
    if (work) {
      const artifact = (id: string) => {
        const params = new URLSearchParams({ ...scope, artifactId: id });
        return {
          id,
          path: `/api/rbac/subjects/${actorId}/crm-module/workspace/artifact?${params}`,
        };
      };
      order = {
        orderId: work.orderId,
        taskId: work.taskId,
        storeId: work.storeId,
        state: work.state,
        ...orderResultFiles(work, artifact),
        receipt: null,
        deliveryStatus:
          (work.paid && work.deliveredAt) || deliveredOrderWorkFile(work)
            ? "available"
            : "pending",
        trackingNumber: null,
      };
    }
    return {
      title: channel.title ?? "",
      canSend: await this.canSendTaskChat(
        actorId,
        task,
        (await this.taskAccess(actorId, task.storeId)).canManageTasks,
      ),
      messages,
      actions,
      participants: visibleParticipants.map((profile) => ({
        ...profile,
        metadata: {},
        allowedMcpServerIds: [],
      })),
      order,
    };
  }

  async send(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
    message: ICrmWorkspaceThreadMessage,
  ) {
    const reply = await this.subject.repository.withSubjectLock(
      { subjectId: actorId },
      () =>
        this.subject.modules.crm.task.withTask(scope, async (task) => {
          const { canManageTasks } = await this.taskAccess(
            actorId,
            scope.storeId,
          );
          await this.assertTaskAccess(task, actorId, canManageTasks);
          await this.assertThread(task, scope);
          if (canDiscussCompletedOrder(task)) {
            throw new Error(
              "Forbidden error. The completed order discussion is read-only. Use the support thread.",
            );
          }
          if (!(await this.canSendTaskChat(actorId, task, canManageTasks))) {
            throw new Error("Permission error. Task chat access is required");
          }
          const profileId = await this.employees.ensureActorProfile(actorId);
          const saved = await this.subject.customerWork.postTaskMessage(task, {
            customerId: actorId,
            profileId,
            chatId: scope.chatId,
            threadId: scope.threadId,
            text: message.text,
            attachments: message.files,
            hasAttachments: Boolean(message.files?.length),
            sourceSystemId: message.operationKey,
          });
          return { message: saved, status: task.status };
        }),
    );
    if (reply.status !== "closed") {
      this.subject.customerWork.wakePendingWork(scope.taskId);
    }
    const [projected] = await new SocialMessages(this.subject).enrich([
      reply.message,
    ]);
    return projected;
  }

  async attachment(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
    file: { messageId: string; attachmentId: string },
    request: Request,
  ) {
    await this.conversationTask(actorId, scope);
    const [chatMessage] =
      await this.subject.modules.social.chatsToMessages.find(
        criteria({ chatId: scope.chatId, messageId: file.messageId }),
      );
    if (!chatMessage) {
      throw new Error("Not Found error. The message attachment is unavailable");
    }
    const result = await this.subject.customerWork.threadAttachment({
      threadId: scope.threadId,
      ...file,
      request,
    });
    await this.conversationTask(actorId, scope);
    return result;
  }

  async artifact(
    actorId: string,
    scope: ICrmWorkspaceThreadQuery,
    artifactId: string,
  ) {
    const { task } = await this.conversationTask(actorId, scope);
    const work = await this.taskOrderWork(task);
    const file = await this.readOrderArtifact(work, artifactId);
    const current = await this.conversationTask(actorId, scope);
    if (
      current.task.orderId !== task.orderId ||
      current.task.customerId !== task.customerId
    )
      throw new Error("Not Found error. The task result changed");
    return file;
  }

  async storeOrderArtifact(
    actorId: string,
    storeId: string,
    orderId: string,
    fileId: string,
  ) {
    await this.storeOrderAccess(actorId, storeId, orderId);
    const work =
      await this.subject.modules.ecommerce.order.work.findByOrder(orderId);
    const file = await this.readOrderArtifact(
      work?.storeId === storeId && work.orderId === orderId ? work : null,
      fileId,
    );
    await this.storeOrderAccess(actorId, storeId, orderId);
    return file;
  }

  private async readOrderArtifact(
    work: Awaited<ReturnType<Service["taskOrderWork"]>>,
    reference: string,
  ) {
    const preview = work?.files.find(
      (file) => file.previewFileId === reference,
    );
    const isDelivered = work?.files.some(
      (file) =>
        file.originalFileId === reference && isReleasedOrderFile(work, file),
    );
    if (!preview && !isDelivered) {
      throw new Error("Not Found error. The order result file is unavailable");
    }
    const file =
      await this.subject.modules.fileStorage.file.privateContent.findById({
        id: preview?.previewFileId ?? reference,
      });
    if (!file) {
      throw new Error("Not Found error. The order result file is unavailable");
    }
    return file;
  }

  validateFunnelStages(
    definition: IFunnel["definition"],
    current: IFunnel | undefined,
    options: ICrmWorkspaceOptions,
    kind: IFunnel["kind"],
    stageId?: string,
  ) {
    for (const stage of definition.stages) {
      if (stageId && stage.id !== stageId) {
        continue;
      }
      const existing = current?.definition.stages.find(
        ({ id }) => id === stage.id,
      );
      if (
        !stage.archived &&
        !stage.behavior &&
        !stage.defaultAssigneeSubjectId &&
        (!existing || existing.archived || existing.defaultAssigneeSubjectId)
      ) {
        throw new Error(
          "Validation error. Select a store employee for the stage",
        );
      }
      if (
        !stage.archived &&
        stage.defaultAssigneeSubjectId &&
        !options.participants.some(
          (person) =>
            person.id === stage.defaultAssigneeSubjectId &&
            (kind !== "individual-service" || person.kind === "ai"),
        )
      ) {
        throw new Error(
          "Validation error. The assignee must be linked to this store",
        );
      }
      const models =
        options.stageModelsByAssignee?.[stage.defaultAssigneeSubjectId ?? ""];
      if (
        !stage.archived &&
        kind === "individual-service" &&
        stage.provider &&
        !models?.[stage.output === "image" ? "image" : "text"].includes(
          stage.provider.modelId,
        )
      ) {
        throw new Error(
          "Validation error. The work model must be available to the assigned store agent",
        );
      }
      if (
        !stage.archived &&
        stage.decisionModelId &&
        !models?.decision.includes(stage.decisionModelId)
      ) {
        throw new Error(
          "Validation error. The Decision model must be available to the assigned store agent",
        );
      }
    }
  }

  assertWorkspaceTask(task: ITask) {
    if (isStoreEmployeeTraining(task.openingKey)) {
      throw new Error("Not Found error. CRM task is unavailable");
    }
  }

  async resumeAfterAssignment(
    previous: ITask,
    assigned: ITask,
    actorId: string,
  ) {
    if (
      previous.assigneeKind !== "human" ||
      assigned.assigneeKind !== "ai" ||
      assigned.assignmentRevision === previous.assignmentRevision
    ) {
      return { task: assigned, resumed: false };
    }
    const resumed = await this.subject.customerWork.resumeAssignedReply(
      assigned,
      actorId,
    );
    return { task: resumed ?? assigned, resumed: Boolean(resumed) };
  }

  async lockFunnelAccess(actorId: string, storeId: string) {
    await this.subject.module.subjectsToEcommerceModuleStores.lockMemberships(
      actorId,
      [storeId],
    );
    await this.access(actorId, storeId);
  }

  async assertEmployeeOwner(actorId: string, storeId: string) {
    if (!(await this.isStoreOwner(actorId, storeId)))
      throw new Error("Permission error. Store ownership is required");
  }
  async assertTaskScope(actorId: string, storeId: string, taskId: string) {
    const { canManageTasks } = await this.taskAccess(actorId, storeId);
    const task = await this.subject.modules.crm.task.get({ storeId, taskId });
    await this.assertTaskAccess(task, actorId, canManageTasks);
    return task;
  }
  async storeFunnel(storeId: string, funnelId: string) {
    return this.subject.modules.ecommerce.storesToCrmModuleFunnels.get(
      storeId,
      funnelId,
    );
  }
  async assertStage(storeId: string, funnelId: string, stageId: string) {
    const funnel = await this.storeFunnel(storeId, funnelId);
    if (!funnel.definition.stages.some((stage) => stage.id === stageId)) {
      throw new Error(
        "Not Found error. The stage does not belong to this funnel",
      );
    }
  }

  async assertWorkspaceOrder(storeId: string, orderId: string) {
    const links = await this.subject.modules.ecommerce.storesToOrders.find(
      criteria({ storeId, orderId }),
    );
    if (
      !links.some((row) => row.storeId === storeId && row.orderId === orderId)
    )
      throw new Error("Not Found error. Order is unavailable in this store");
  }
  async assertOffer(storeId: string, offerId: string) {
    const offer =
      await this.subject.modules.ecommerce.storesToProducts.findById({
        id: offerId,
      });
    if (!offer || offer.storeId !== storeId)
      throw new Error("Not Found error. Offer is unavailable in this store");
  }
  async checkParticipants(
    actorId: string,
    storeId: string,
    participantIds: string[],
  ) {
    const { canManageTasks } = await this.taskAccess(actorId, storeId);
    if (participantIds.some((id) => id !== actorId) && !canManageTasks)
      throw new Error(
        "Permission error. Managing task participants requires a store manager",
      );
    return canManageTasks;
  }
  async createEmployee(
    actorId: string,
    input: ICrmWorkspaceInputs["createEmployee"],
  ) {
    return new CreateEmployee(this).execute(actorId, input);
  }
  async setEmployeeWorkWallet(
    actorId: string,
    input: ICrmWorkspaceInputs["setEmployeeWorkWallet"],
  ) {
    return new SetEmployeeWorkWallet(this).execute(actorId, input);
  }
  async openEmployeeChat(
    actorId: string,
    input: ICrmWorkspaceInputs["openEmployeeChat"],
  ) {
    return new OpenEmployeeChat(this).execute(actorId, input);
  }
  async createEmployeeThread(
    actorId: string,
    input: ICrmWorkspaceInputs["createEmployeeThread"],
  ) {
    return new CreateEmployeeThread(this).execute(actorId, input);
  }
  async joinTaskChat(
    actorId: string,
    input: ICrmWorkspaceInputs["joinTaskChat"],
  ) {
    return new JoinTaskChat(this).execute(actorId, input);
  }
  async openOrderWork(
    actorId: string,
    input: ICrmWorkspaceInputs["openOrderWork"],
  ) {
    return new OpenOrderWork(this).execute(actorId, input);
  }
  async askOffer(actorId: string, input: ICrmWorkspaceInputs["askOffer"]) {
    return new AskOffer(this).execute(actorId, input);
  }
  async addOffer(actorId: string, input: ICrmWorkspaceInputs["addOffer"]) {
    return new AddOffer(this).execute(actorId, input);
  }
  async fulfill(actorId: string, input: ICrmWorkspaceInputs["fulfill"]) {
    return new Fulfill(this).execute(actorId, input);
  }
  async createFunnel(
    actorId: string,
    input: ICrmWorkspaceInputs["createFunnel"],
  ) {
    return new CreateFunnel(this).execute(actorId, input);
  }
  async saveFunnelSettings(
    actorId: string,
    input: ICrmWorkspaceInputs["saveFunnelSettings"],
  ) {
    return new SaveFunnelSettings(this).execute(actorId, input);
  }
  async createFunnelStage(
    actorId: string,
    input: ICrmWorkspaceInputs["createFunnelStage"],
  ) {
    return new CreateFunnelStage(this).execute(actorId, input);
  }
  async updateFunnelStage(
    actorId: string,
    input: ICrmWorkspaceInputs["updateFunnelStage"],
  ) {
    return new UpdateFunnelStage(this).execute(actorId, input);
  }
  async moveFunnelStage(
    actorId: string,
    input: ICrmWorkspaceInputs["moveFunnelStage"],
  ) {
    return new MoveFunnelStage(this).execute(actorId, input);
  }
  async deleteFunnelStage(
    actorId: string,
    input: ICrmWorkspaceInputs["deleteFunnelStage"],
  ) {
    return new DeleteFunnelStage(this).execute(actorId, input);
  }
  async transition(actorId: string, input: ICrmWorkspaceInputs["transition"]) {
    return new Transition(this).execute(actorId, input);
  }
  async assign(actorId: string, input: ICrmWorkspaceInputs["assign"]) {
    return new Assign(this).execute(actorId, input);
  }
}
