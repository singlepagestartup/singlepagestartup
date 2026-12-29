import type { TChatHistory } from "@sps/rbac/models/subject/sdk/model/src/lib/chat-access";
import { createId } from "@paralleldrive/cuid2";
import { internationalization } from "@sps/shared-configuration";
import {
  route,
  type IModel as Membership,
} from "@sps/social/relations/profiles-to-chats/sdk/model";
import type { Service as Subject } from "../../index";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";
import { Service as Grants } from "../../../startup/social-module/chat/grants";

interface IProfileChatScope {
  subjectId: string;
  profileId: string;
  chatId: string;
}

interface IInvitation {
  chatId: string;
  subjectId: string;
  profileId?: string;
  agentSubjectId?: string;
  history?: TChatHistory;
}

export class Service {
  constructor(protected readonly subject: Subject) {}

  protected async isMember({ profileId, chatId }: IProfileChatScope) {
    const links = await this.subject.modules.social.profilesToChats.find(
      criteria({ profileId, chatId }),
    );
    return links.some((link) => link.variant !== "hidden");
  }

  async findChat(input: IProfileChatScope, operation: "read" | "delete") {
    if (operation === "read") {
      await this.assertProfileCanReadChat(input);
    } else if (!(await this.isMember(input))) {
      throw new Error(
        "Not found error. Requested social-module chat not found",
      );
    }

    const chat = await this.subject.modules.social.chat.findById({
      id: input.chatId,
    });
    if (!chat) {
      throw new Error(
        "Not found error. Requested social-module chat not found",
      );
    }
    return chat;
  }

  async assertProfileCanAccessChat(input: IProfileChatScope) {
    if (await this.isMember(input)) {
      return;
    }
    throw new Error(
      "Authorization error. Requested social-module chat does not belong to profile",
    );
  }

  async assertProfileCanReadChat(input: IProfileChatScope) {
    if (await this.isMember(input)) return;
    throw new Error(
      "Permission error. Requested profile cannot access this chat",
    );
  }

  async invite(input: IInvitation) {
    const { chatId, subjectId, agentSubjectId, history } = input;
    if (Boolean(input.profileId) === Boolean(agentSubjectId)) {
      throw new Error("Validation error. Choose one profile or agent");
    }
    return this.subject.repository.withChatSettingsLock(chatId, async () => {
      await this.subject.chatOwnership.assertOwner(subjectId, chatId);
      const social = this.subject.modules.social;
      const chat = await social.chat.findById({ id: chatId });
      if (!chat) throw new Error("Not Found error. Chat not found");
      if (chat.variant === "store-employee") {
        throw new Error(
          "Permission error. Store employee conversations are private",
        );
      }
      const ordinary = chat.variant === "default";
      if (!ordinary && history !== undefined) {
        throw new Error("Validation error. This chat manages its own history");
      }

      let profileId = input.profileId;
      if (agentSubjectId) {
        const allowed = await this.subject.chatAgentInvitations.execute({
          subjectId,
          agentIds: [agentSubjectId],
        });
        if (!allowed.has(agentSubjectId)) {
          if (!ordinary)
            throw new Error("Not Found error. Agent is unavailable");
          return this.inviteEmployee(subjectId, chatId, agentSubjectId);
        }
        const profile = await this.agentProfile(
          chatId,
          agentSubjectId,
          subjectId,
        );
        if ("membership" in profile) return profile.membership;
        profileId = profile.id;
      } else if (profileId) {
        const profile = await social.profile.findById({ id: profileId });
        if (profile && !["default", "telegram"].includes(profile.variant)) {
          throw new Error(
            "Permission error. Invite a personal profile or select an agent",
          );
        }
        if (!profile) {
          throw new Error("Not Found error. Profile not found");
        }
        const [existing] = await social.profilesToChats.find(
          criteria({ chatId, profileId }),
        );
        if (existing) return existing;
      }
      if (!profileId) throw new Error("Validation error. Missing profile");

      const grants = new Grants(this.subject);
      const recipients = await grants.subjectsForProfile(profileId);
      if (
        recipients.length > 1 ||
        (ordinary && history === "all" && recipients.length !== 1) ||
        (agentSubjectId &&
          recipients.length === 1 &&
          recipients[0] !== agentSubjectId)
      ) {
        throw new Error(
          "Validation error. Chat history needs a single profile owner",
        );
      }

      if (agentSubjectId) {
        await this.subject.module.subjectsToSocialModuleProfiles.create({
          data: {
            subjectId,
            socialModuleProfileId: profileId,
            variant: "assistant",
          },
        });
      }
      const membership = await social.profilesToChats.create({
        data: {
          chatId,
          profileId,
          ...(ordinary && {
            variant: "invited",
            createdAt: await this.subject.chatHistoryRead.chatPlacementTime(
              chatId,
              "invite",
            ),
          }),
        },
      });
      for (const recipient of recipients) {
        await grants.invite(chatId, recipient, !ordinary || history === "all");
      }
      if (ordinary && history === "all") {
        const role = await this.subject.protectedContent.personalRoleId(
          recipients[0],
        );
        await this.subject.protectedContent.setRole(
          route + "/" + membership.id,
          ["GET"],
          role,
          true,
        );
      }
      return membership;
    });
  }

  private async inviteEmployee(
    ownerId: string,
    chatId: string,
    agentId: string,
  ) {
    const employee = await this.subject.storeEmployees.directEmployee(
      ownerId,
      agentId,
    );
    if (!employee) throw new Error("Not Found error. Agent is unavailable");

    const owner = await this.subject.chatAgentInvitations.privateEmployeeChat(
      ownerId,
      chatId,
    );
    if (!owner) {
      throw new Error(
        "Conflict error. Start a new private chat to invite this employee",
      );
    }
    const grants = new Grants(this.subject);
    await grants.remove(chatId, ownerId);
    await this.subject.protectedContent.removeRecordPermissions([
      route + "/" + owner.id,
    ]);
    const { social } = this.subject.modules;
    const chat = await social.chat.update({
      id: chatId,
      data: { variant: "store-employee" },
    });
    if (!chat) throw new Error("Conflict error. Chat is unavailable");
    const member = await social.profilesToChats.create({
      data: { chatId, profileId: employee.profileId, variant: "default" },
    });
    await grants.grantScoped(ownerId, chatId);
    await this.subject.storeEmployees.scopeForChat(ownerId, chat);
    return member;
  }

  private async agentProfile(
    chatId: string,
    subjectId: string,
    ownerId: string,
  ): Promise<{ id: string } | { membership: Membership }> {
    const agent = await this.subject.findById({ id: subjectId });
    if (!agent)
      throw new Error("Not found error. Requested agent subject not found");
    if (agent.variant !== "agent") {
      throw new Error(
        'Validation error. Requested subject must have variant="agent"',
      );
    }
    const social = this.subject.modules.social;
    const ownership = this.subject.module.subjectsToSocialModuleProfiles;
    const ids = (
      await ownership.find(criteria({ subjectId, variant: "default" }))
    ).map((link) => link.socialModuleProfileId);
    if (ids.length) {
      const profiles = await social.profile.find(
        inIds("id", ids, { variant: "artificial-intelligence" }),
      );
      if (profiles.length) {
        const [membership] = await social.profilesToChats.find(
          inIds(
            "profileId",
            profiles.map((profile) => profile.id),
            { chatId },
          ),
        );
        if (membership) {
          const links = await ownership.find(
            criteria({
              subjectId: ownerId,
              socialModuleProfileId: membership.profileId,
              variant: "assistant",
            }),
          );
          if (links.length !== 1 || membership.variant === "hidden") {
            throw new Error(
              "Permission error. Assistant profile is unavailable",
            );
          }
          return { membership };
        }
      }
    }

    const title = agent.slug || "Agent";
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80) || "agent";
    const profile = await social.profile.create({
      data: {
        variant: "artificial-intelligence",
        className: "",
        adminTitle: title,
        slug: slug + "-" + createId().slice(0, 8),
        title: { [internationalization.defaultLanguage.code]: title },
        subtitle: {},
        description: {},
      },
    });
    await ownership.create({
      data: { subjectId, socialModuleProfileId: profile.id },
    });
    return { id: profile.id };
  }

  async removeHistoryGrants(rows: Membership[]) {
    const paths = rows
      .filter((row) => row.variant === "invited")
      .map((row) => route + "/" + row.id);
    if (paths.length)
      await this.subject.protectedContent.removeRecordPermissions(paths);
  }

  async revokeHistory(actorId: string, chatId: string, membershipId: string) {
    return this.subject.repository.withChatSettingsLock(chatId, async () => {
      await this.subject.chatOwnership.assertOwner(actorId, chatId);
      const membership =
        await this.subject.modules.social.profilesToChats.findById({
          id: membershipId,
        });
      if (
        !membership ||
        membership.chatId !== chatId ||
        membership.variant !== "invited"
      ) {
        throw new Error("Not found error. Chat invitation is unavailable");
      }
      const grants = new Grants(this.subject);
      const recipients = await grants.subjectsForProfile(membership.profileId);
      if (recipients.length !== 1) {
        throw new Error(
          "Conflict error. Chat history needs a single profile owner",
        );
      }
      const [subjectId] = recipients;
      const role =
        await this.subject.protectedContent.existingPersonalRoleId(subjectId);
      await this.subject.protectedContent.setRole(
        `${route}/${membership.id}`,
        ["GET"],
        role,
        false,
      );
      const history = await this.subject.chatHistoryRead.chatHistory({
        subjectId,
        chatId,
      });
      if (history?.after) {
        await grants.revokeHistory(chatId, subjectId, history.after, role);
      }
    });
  }

  async remove(subjectId: string, chatId: string, profileId: string) {
    return this.subject.repository.withChatSettingsLock(chatId, async () => {
      await this.subject.chatOwnership.assertOwner(subjectId, chatId);
      const chat = await this.subject.modules.social.chat.findById({
        id: chatId,
      });
      if (chat?.variant === "store-employee") {
        throw new Error(
          "Permission error. Store employee conversations are private",
        );
      }
      const members = this.subject.modules.social.profilesToChats;
      const rows = await members.find(criteria({ chatId }));
      const leaving = rows.filter((row) => row.profileId === profileId);
      if (!leaving.length) {
        throw new Error(
          "Not found error. Requested social-module chat member not found",
        );
      }
      if (
        !rows.some(
          (row) => row.profileId !== profileId && row.variant !== "hidden",
        )
      ) {
        throw new Error(
          "Validation error. Cannot remove the last profile from a chat",
        );
      }
      await this.removeHistoryGrants(leaving);
      const grants = new Grants(this.subject);
      const recipients = await grants.subjectsForProfile(profileId);
      const remaining = rows.filter(
        (row) => row.profileId !== profileId && row.variant !== "hidden",
      );
      const remainingRecipients = new Set(
        (
          await Promise.all(
            remaining.map(({ profileId: id }) => grants.subjectsForProfile(id)),
          )
        ).flat(),
      );
      for (const recipient of recipients) {
        if (!remainingRecipients.has(recipient)) {
          await grants.remove(chatId, recipient);
        }
      }
      const removed: Membership[] = [];
      for (const membership of leaving) {
        removed.push(await members.delete({ id: membership.id }));
      }
      for (const recipient of recipients) {
        if (remainingRecipients.has(recipient)) {
          const history = await this.subject.chatHistoryRead.chatHistory({
            subjectId: recipient,
            chatId,
          });
          if (history?.after) {
            const role =
              await this.subject.protectedContent.existingPersonalRoleId(
                recipient,
              );
            await grants.revokeHistory(chatId, recipient, history.after, role);
          }
        }
      }
      return removed;
    });
  }
}
