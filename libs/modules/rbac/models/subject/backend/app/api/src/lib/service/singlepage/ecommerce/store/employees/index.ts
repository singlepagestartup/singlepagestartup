import type { IModel as IChat } from "@sps/social/models/chat/sdk/model";
import type { IModel as IProfile } from "@sps/social/models/profile/sdk/model";
import {
  type IStoreEmployee,
  type IStoreEmployeeChat,
  type IStoreEmployeeTraining,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../index";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";
import { Service as ChatGrants } from "../../../../startup/social-module/chat/grants";

export const storeEmployeeChatSlugPrefix = "store-employee-training-";

export interface IStoreEmployeeTrainingScope {
  storeId: string;
  subjectId: string;
  profileId: string;
  actorProfileId: string;
  chatId: string;
  threadId: string;
}

type TChatIdentity = Pick<IChat, "id" | "variant"> &
  Partial<Pick<IChat, "slug" | "sourceSystemId">>;

export interface IDirectMessage {
  storeId: string;
  requesterId: string;
  executorId: string;
  messageId: string;
}

function groupBy<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

interface IStoreGrant {
  ecommerceModuleStoreId: string;
  variant: string;
}

function employeeStore(grants: IStoreGrant[]) {
  const stores = new Set(
    grants
      .filter(({ variant }) => variant === "crm-agent")
      .map(({ ecommerceModuleStoreId }) => ecommerceModuleStoreId),
  );
  if (
    stores.size !== 1 ||
    grants.some(({ variant }) => variant === "assistant")
  ) {
    return undefined;
  }
  return stores.values().next().value;
}

export class Service {
  constructor(private readonly subject: Subject) {}

  private get social() {
    return this.subject.modules.social;
  }

  async ownerMembership(actorId: string, storeId: string) {
    const owners =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({
          subjectId: actorId,
          ecommerceModuleStoreId: storeId,
          variant: "owner",
        }),
      );
    const owner = owners.find(
      (link) =>
        link.subjectId === actorId &&
        link.ecommerceModuleStoreId === storeId &&
        link.variant === "owner",
    );
    return owner ? { variant: "owner" as const } : undefined;
  }

  async canManage(actorId: string, storeId: string) {
    return Boolean(await this.ownerMembership(actorId, storeId));
  }

  async assertManager(actorId: string, storeId: string) {
    if (!(await this.canManage(actorId, storeId))) {
      throw new Error(
        "Permission error. Store employee management requires an owner",
      );
    }
  }

  private async profiles(subjectId: string) {
    const { params } = criteria({ subjectId, variant: "default" });
    const links = await this.subject.module.subjectsToSocialModuleProfiles.find(
      {
        params: {
          ...params,
          orderBy: {
            and: [
              { column: "createdAt", method: "asc" },
              { column: "id", method: "asc" },
            ],
          },
        },
      },
    );
    const profiles = await Promise.all(
      links.map(({ socialModuleProfileId }) =>
        this.social.profile.findById({ id: socialModuleProfileId }),
      ),
    );
    return profiles.filter((profile) => profile !== null);
  }

  async human(subjectId: string) {
    const subject = await this.subject.findById({ id: subjectId });
    if (!subject || subject.variant === "agent") {
      return undefined;
    }
    const profiles = await this.profiles(subjectId);
    const profile = profiles.find(
      ({ variant }) => variant !== "artificial-intelligence",
    );
    const name = (profile && this.name(profile)) || subject.slug;
    if (!name) {
      return undefined;
    }
    return {
      id: subjectId,
      name,
      kind: "human" as const,
      profile,
    };
  }

  async agentProfile(subjectId: string) {
    const profiles = await this.profiles(subjectId);
    const aiProfiles = profiles.filter(
      (profile) => profile.variant === "artificial-intelligence",
    );
    if (aiProfiles.length === 1) {
      return aiProfiles[0];
    }
    return undefined;
  }

  name(profile: IProfile) {
    return profile.title?.ru || profile.title?.en || profile.adminTitle;
  }

  async employee(storeId: string, subjectId: string) {
    const [agent, grants, profile] = await Promise.all([
      this.subject.findById({ id: subjectId }),
      this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({ subjectId }),
      ),
      this.agentProfile(subjectId),
    ]);
    if (agent?.variant !== "agent" || !profile) {
      return undefined;
    }
    if (employeeStore(grants) !== storeId) {
      return undefined;
    }
    const profileGrants =
      await this.subject.module.subjectsToSocialModuleProfiles.find(
        criteria({ socialModuleProfileId: profile.id }),
      );
    if (profileGrants.some((grant) => grant.subjectId !== subjectId)) {
      return undefined;
    }
    return { id: agent.id, profileId: profile.id, name: this.name(profile) };
  }

  async list(storeId: string, ids: string[]): Promise<IStoreEmployee[]> {
    const employees = await Promise.all(
      ids.map((id) => this.employee(storeId, id)),
    );
    return employees.filter((employee) => employee !== undefined);
  }

  async assertAgent(actorId: string, storeId: string, subjectId: string) {
    await this.assertManager(actorId, storeId);
    const employee = await this.employee(storeId, subjectId);
    if (!employee) {
      throw new Error("Not Found error. Store employee is unavailable");
    }
    return employee;
  }

  async ensureActorProfile(subjectId: string) {
    const profiles = await this.profiles(subjectId);
    const existing = profiles.find(
      (profile) => profile.variant !== "artificial-intelligence",
    );
    if (existing) {
      return existing.id;
    }
    const profile = await this.social.profile.create({
      data: { variant: "default" },
    });
    await this.subject.module.subjectsToSocialModuleProfiles.create({
      data: {
        subjectId,
        socialModuleProfileId: profile.id,
        variant: "default",
      },
    });
    return profile.id;
  }

  private unavailable(): never {
    throw new Error(
      "Not Found error. Store employee conversation is unavailable",
    );
  }

  async scopeForChat(
    actorId: string,
    chat: TChatIdentity,
    requestedThreadId?: string,
  ): Promise<IStoreEmployeeTrainingScope> {
    const { scope } = await this.scopedChat(actorId, chat, requestedThreadId);
    return scope;
  }

  private async scopedChat(
    actorId: string,
    chat: TChatIdentity,
    requestedThreadId?: string,
  ) {
    if (!(await new ChatGrants(this.subject).canReadScoped(actorId, chat.id))) {
      this.unavailable();
    }
    return this.validateChatScope(actorId, chat, requestedThreadId);
  }

  private async validateChatScope(
    actorId: string,
    chat: TChatIdentity,
    requestedThreadId?: string,
  ) {
    if (
      chat.variant !== "store-employee" ||
      !(await this.subject.chatOwnership.isOwner(actorId, chat.id))
    ) {
      this.unavailable();
    }
    const [profiles, members, threads] = await Promise.all([
      this.profiles(actorId),
      this.social.profilesToChats.find(criteria({ chatId: chat.id })),
      this.social.chatsToThreads.find(criteria({ chatId: chat.id })),
    ]);
    if (
      members.length !== 2 ||
      members.some(({ variant }) => variant !== "default")
    ) {
      this.unavailable();
    }
    const actorProfile = profiles.find(
      (profile) =>
        profile.variant !== "artificial-intelligence" &&
        members.some((member) => member.profileId === profile.id),
    );
    const other = members.find(
      (member) => member.profileId !== actorProfile?.id,
    );
    if (!actorProfile || !other) {
      this.unavailable();
    }
    const assignments =
      await this.subject.module.subjectsToSocialModuleProfiles.find(
        criteria({
          socialModuleProfileId: other.profileId,
          variant: "default",
        }),
      );
    if (assignments.length !== 1) {
      this.unavailable();
    }
    const subjectId = assignments[0].subjectId;
    const employee = await this.directEmployee(actorId, subjectId);
    if (!employee || employee.profileId !== other.profileId) {
      this.unavailable();
    }
    const { storeId } = employee;
    const defaults = threads.filter(({ variant }) => variant === "default");
    const threadIds = threads.map(({ threadId }) => threadId);
    if (
      defaults.length !== 1 ||
      threads.some(
        ({ variant }) => variant !== "default" && variant !== "custom",
      ) ||
      new Set(threadIds).size !== threadIds.length ||
      (requestedThreadId !== undefined &&
        !threadIds.includes(requestedThreadId)) ||
      !members.some((member) => member.profileId === employee.profileId)
    ) {
      this.unavailable();
    }
    const placements = await this.social.chatsToThreads.find({
      params: {
        filters: {
          and: [{ column: "threadId", method: "inArray", value: threadIds }],
        },
      },
    });
    if (
      placements.length !== threadIds.length ||
      placements.some(({ chatId }) => chatId !== chat.id)
    ) {
      this.unavailable();
    }

    const scope = {
      storeId,
      subjectId,
      profileId: employee.profileId,
      actorProfileId: actorProfile.id,
      chatId: chat.id,
      threadId: requestedThreadId ?? defaults[0].threadId,
    };
    return { scope, actorProfile, threadIds };
  }

  async searchDirectEmployees(actorId: string, query: string, limit: number) {
    const stores = this.subject.module.subjectsToEcommerceModuleStores;
    const owners = await stores.find(
      criteria({ subjectId: actorId, variant: "owner" }),
    );
    if (!owners.length) return [];
    const owned = new Set(
      owners.map(({ ecommerceModuleStoreId }) => ecommerceModuleStoreId),
    );
    const links = await stores.find(
      inIds("ecommerceModuleStoreId", owned, { variant: "crm-agent" }),
    );
    if (!links.length) return [];

    const ids = new Set(links.map(({ subjectId }) => subjectId));
    const profiles = this.subject.module.subjectsToSocialModuleProfiles;
    const [grants, agents, assignments] = await Promise.all([
      stores.find(inIds("subjectId", ids)),
      this.subject.find(inIds("id", ids, { variant: "agent" })),
      profiles.find(inIds("subjectId", ids, { variant: "default" })),
    ]);
    if (!assignments.length) return [];
    const profileIds = assignments.map(
      ({ socialModuleProfileId }) => socialModuleProfileId,
    );
    const [records, ownersByProfile] = await Promise.all([
      this.social.profile.find(
        inIds("id", profileIds, { variant: "artificial-intelligence" }),
      ),
      profiles.find(inIds("socialModuleProfileId", profileIds)),
    ]);
    const profilesById = new Map(
      records.map((profile) => [profile.id, profile]),
    );
    const memberships = groupBy(grants, (row) => row.subjectId);
    const linksByAgent = groupBy(assignments, (row) => row.subjectId);
    const profileOwners = groupBy(
      ownersByProfile,
      (row) => row.socialModuleProfileId,
    );
    const term = query.toLocaleLowerCase();
    return agents
      .flatMap(({ id, variant, slug }) => {
        const storeId = employeeStore(memberships.get(id) ?? []);
        if (!storeId || !owned.has(storeId)) return [];
        const matches = new Set(
          linksByAgent
            .get(id)
            ?.map(({ socialModuleProfileId }) => socialModuleProfileId)
            .filter((profileId) => profilesById.has(profileId)),
        );
        const [profileId] = matches;
        if (
          matches.size !== 1 ||
          !profileOwners.get(profileId)?.every((row) => row.subjectId === id)
        ) {
          return [];
        }
        const profile = profilesById.get(profileId)!;
        const displayName = this.name(profile);
        if (
          ![displayName, profile.title?.en, profile.title?.ru, slug].some(
            (value) => value?.toLocaleLowerCase().includes(term),
          )
        )
          return [];
        return [{ id, variant, slug, displayName }];
      })
      .sort(
        (a, b) =>
          a.displayName.localeCompare(b.displayName) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, limit);
  }

  async directEmployee(actorId: string, subjectId: string) {
    const links =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({ subjectId, variant: "crm-agent" }),
      );
    const stores = new Set(links.map((link) => link.ecommerceModuleStoreId));
    if (stores.size !== 1) {
      return undefined;
    }
    const storeId = links[0].ecommerceModuleStoreId;
    if (!(await this.canManage(actorId, storeId))) {
      return undefined;
    }
    const employee = await this.employee(storeId, subjectId);
    return employee && { ...employee, storeId };
  }

  async requireDirectMessage(input: IDirectMessage) {
    const { messageId, requesterId } = input;
    const [chats, threads, authors, message] = await Promise.all([
      this.social.chatsToMessages.find(criteria({ messageId })),
      this.social.threadsToMessages.find(criteria({ messageId })),
      this.social.profilesToMessages.find(
        criteria({ messageId, variant: "default" }),
      ),
      this.social.message.findById({ id: messageId }),
    ]);
    if (
      message?.variant !== "customer-work" ||
      message.workReplyKey ||
      chats.length !== 1 ||
      threads.length !== 1 ||
      authors.length !== 1 ||
      chats[0].variant === "hidden" ||
      threads[0].variant === "hidden"
    ) {
      this.unavailable();
    }
    const { threadId } = threads[0];
    const { chatId } = chats[0];
    const [chat, task] = await Promise.all([
      this.social.chat.findById({ id: chatId }),
      this.social.threadsToCrmModuleTasks.forThread(threadId, chatId),
    ]);
    if (!chat || task) {
      this.unavailable();
    }
    const scope = await this.scopeForChat(requesterId, chat, threadId);
    if (
      scope.subjectId !== input.executorId ||
      scope.storeId !== input.storeId ||
      scope.actorProfileId !== authors[0].profileId
    ) {
      this.unavailable();
    }
    return scope;
  }

  private async existingChat(actorId: string, profileId: string) {
    const members = await this.social.profilesToChats.find(
      criteria({ profileId, variant: "default" }),
    );
    if (!members.length) {
      return undefined;
    }
    const { params } = inIds(
      "id",
      members.map(({ chatId }) => chatId),
      { variant: "store-employee" },
    );
    const chats = await this.social.chat.find({
      params: {
        ...params,
        orderBy: {
          and: [
            { column: "createdAt", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    for (const chat of chats) {
      if (await this.subject.chatOwnership.isOwner(actorId, chat.id)) {
        return chat;
      }
    }
    return undefined;
  }

  async currentChat(
    actorId: string,
    storeId: string,
    employeeId: string,
  ): Promise<IStoreEmployeeTraining | undefined> {
    const employee = await this.employee(storeId, employeeId);
    if (!employee) {
      return undefined;
    }
    const chat = await this.existingChat(actorId, employee.profileId);
    if (!chat) {
      return undefined;
    }
    const { scope, actorProfile, threadIds } = await this.scopedChat(
      actorId,
      chat,
    );
    const { chatId, threadId, profileId } = scope;
    const records = await this.social.thread.find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: threadIds }],
        },
        orderBy: {
          and: [
            { column: "createdAt", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    if (records.length !== threadIds.length) {
      this.unavailable();
    }
    const threads = records
      .map(({ id, title, adminTitle }) => ({ id, title: title || adminTitle }))
      .sort((a, b) => Number(b.id === threadId) - Number(a.id === threadId));
    return { chatId, threadId, profileId, actorProfile, threads };
  }

  private async openChat(
    actorId: string,
    storeId: string,
    employee: IStoreEmployee,
  ): Promise<IStoreEmployeeChat> {
    const existing = await this.existingChat(actorId, employee.profileId);
    if (existing) {
      const { chatId, threadId } = await this.scopeForChat(actorId, existing);
      return {
        id: employee.id,
        profileId: employee.profileId,
        chatId,
        threadId,
      };
    }

    const actorProfileId = await this.ensureActorProfile(actorId);
    const chat = await this.subject.chatOwnership.create(actorId, {
      title: employee.name,
      variant: "store-employee",
    });
    const thread = await this.social.thread.create({
      data: { title: employee.name, variant: "default" },
    });
    for (const profileId of [actorProfileId, employee.profileId]) {
      await this.social.profilesToChats.create({
        data: { chatId: chat.id, profileId, variant: "default" },
      });
    }
    await this.social.chatsToThreads.create({
      data: { chatId: chat.id, threadId: thread.id, variant: "default" },
    });
    const grants = new ChatGrants(this.subject);
    await grants.grantScoped(actorId, chat.id);

    return {
      id: employee.id,
      profileId: employee.profileId,
      chatId: chat.id,
      threadId: thread.id,
    };
  }

  async open(actorId: string, input: { storeId: string; subjectId: string }) {
    const storeId = input.storeId.toLowerCase();
    return this.subject.repository.withStoreEmployeeLock(actorId, async () => {
      const employee = await this.assertAgent(
        actorId,
        storeId,
        input.subjectId,
      );
      return this.openChat(actorId, storeId, employee);
    });
  }

  async createThread(
    actorId: string,
    input: {
      storeId: string;
      subjectId: string;
      title: string;
      operationKey: string;
    },
  ): Promise<IStoreEmployeeChat> {
    const storeId = input.storeId.toLowerCase();
    return this.subject.repository.withStoreEmployeeLock(actorId, async () => {
      const employee = await this.assertAgent(
        actorId,
        storeId,
        input.subjectId,
      );
      const chat = await this.openChat(actorId, storeId, employee);
      await this.subject.chatOwnership.assertOwner(actorId, chat.chatId);
      const slug = `store-employee-thread-${chat.chatId}-${input.operationKey.toLowerCase()}`;
      const [previous] = await this.social.thread.find(criteria({ slug }));
      if (previous) {
        const links = await this.social.chatsToThreads.find(
          criteria({ threadId: previous.id }),
        );
        if (
          previous.title !== input.title ||
          previous.variant !== "custom" ||
          links.length !== 1 ||
          links[0].chatId !== chat.chatId ||
          links[0].variant !== "custom"
        ) {
          throw new Error(
            "Conflict error. This request key belongs to another thread",
          );
        }
        return { ...chat, threadId: previous.id };
      }
      const thread = await this.social.thread.create({
        data: { slug, title: input.title, variant: "custom" },
      });
      await this.social.chatsToThreads.create({
        data: { chatId: chat.chatId, threadId: thread.id, variant: "custom" },
      });
      return { ...chat, threadId: thread.id };
    });
  }

  async create(
    actorId: string,
    input: { storeId: string; name: string; operationKey: string },
  ) {
    const storeId = input.storeId.toLowerCase();
    const slug = `store-employee-${storeId}-${actorId}-${input.operationKey.toLowerCase()}`;
    return this.subject.repository.withStoreEmployeeLock(actorId, async () => {
      await this.assertManager(actorId, storeId);
      const store = await this.subject.modules.ecommerce.store.findById({
        id: storeId,
      });
      if (!store) {
        throw new Error("Not Found error. Store is unavailable");
      }

      const [existing] = await this.subject.find(criteria({ slug }));
      if (existing) {
        const employee = await this.employee(storeId, existing.id);
        if (!employee) {
          throw new Error(
            "Conflict error. Employee creation key is already in use",
          );
        }
        return this.openChat(actorId, storeId, employee);
      }

      const agent = await this.subject.create({
        data: { slug, variant: "agent" },
      });
      const profile = await this.social.profile.create({
        data: {
          slug,
          title: { ru: input.name, en: input.name },
          adminTitle: input.name,
          variant: "artificial-intelligence",
        },
      });
      await this.subject.module.subjectsToSocialModuleProfiles.create({
        data: {
          subjectId: agent.id,
          socialModuleProfileId: profile.id,
          variant: "default",
        },
      });
      await this.subject.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: agent.id,
          ecommerceModuleStoreId: storeId,
          variant: "crm-agent",
        },
      });
      await this.subject.workPayment.registerEmployee(storeId, agent.id);
      return this.openChat(actorId, storeId, {
        id: agent.id,
        name: input.name,
        profileId: profile.id,
      });
    });
  }
}
