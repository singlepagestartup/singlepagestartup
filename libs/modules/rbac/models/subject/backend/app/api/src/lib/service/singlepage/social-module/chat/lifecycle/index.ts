import { api as subjectsToSocialModuleProfilesApi } from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/server";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { isUniqueConstraintError } from "@sps/backend-utils";
import { type IModel as ISocialModuleChat } from "@sps/social/models/chat/sdk/model";
import { api as socialModuleProfileApi } from "@sps/social/models/profile/sdk/server";
import {
  IModel as ISocialModuleThread,
  selectPrimaryLinkedThread,
} from "@sps/social/models/thread/sdk/model";

import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Service as ProfileOwnership } from "../../../../startup/social-module/profile/ownership";

import type { Service as SubjectService } from "../../../index";
import { storeEmployeeChatSlugPrefix } from "../../../ecommerce/store/employees";
import { Service as Membership } from "../../../../startup/social-module/chat/membership";
import { Service as Grants } from "../../../../startup/social-module/chat/grants";
import { route as membershipRoute } from "@sps/social/relations/profiles-to-chats/sdk/model";

export class Service {
  protected service: SubjectService;

  constructor(service: SubjectService) {
    this.service = service;
  }

  async createPersonalChat(props: {
    subjectId: string;
    data: Partial<ISocialModuleChat>;
    requestedSocialModuleProfileId?: string;
  }) {
    const input = props.data;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new Error("Validation error. Invalid chat payload");
    }
    if (
      (input.variant !== undefined &&
        !["default", "ai-chat", "knowledge"].includes(input.variant)) ||
      input.sourceSystemId != null ||
      input.id != null ||
      input.slug != null ||
      "deletedAt" in input
    ) {
      throw new Error(
        "Forbidden error. Chat identity and business conversations are managed by the server",
      );
    }
    const data: Partial<ISocialModuleChat> = {
      variant: input.variant ?? "default",
      title: input.title,
      description: input.description,
    };

    return this.service.repository.withSubjectLock(
      { subjectId: props.subjectId, savepoint: true },
      async () => {
        const profileId = await this.resolvePersonalProfileId(props);
        return this.createChatWithDefaultThread({
          subjectId: props.subjectId,
          requestedSocialModuleProfileId: profileId,
          autoBootstrapProfile: false,
          data,
        });
      },
    );
  }

  async createChatWithDefaultThread(props: {
    subjectId: string;
    data: Partial<ISocialModuleChat>;
    requestedSocialModuleProfileId?: string;
    autoBootstrapProfile: boolean;
  }): Promise<{
    socialModuleChat: ISocialModuleChat;
    socialModuleProfileId: string;
    socialModuleDefaultThread: ISocialModuleThread;
  }> {
    if (props.data?.variant === "order-support") {
      throw new Error("Forbidden error. Open order support from the order");
    }
    if (
      props.data?.variant === "store-employee" ||
      (typeof props.data?.slug === "string" &&
        props.data.slug.startsWith(storeEmployeeChatSlugPrefix))
    ) {
      throw new Error(
        "Forbidden error. Store employee conversations are managed by the store workspace",
      );
    }
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const socialModuleProfileId = await this.resolveSubjectProfileId({
      subjectId: props.subjectId,
      requestedSocialModuleProfileId: props.requestedSocialModuleProfileId,
      autoBootstrapProfile: props.autoBootstrapProfile,
    });

    return withConsistencyTransaction(this.service.repository.db, async () => {
      const socialModuleChat = await this.service.chatOwnership.create(
        props.subjectId,
        props.data,
      );
      const membership =
        await this.service.modules.social.profilesToChats.create({
          data: {
            profileId: socialModuleProfileId,
            chatId: socialModuleChat.id,
          },
        });
      await new Grants(this.service).forChat(socialModuleChat.id, [
        `${membershipRoute}/${membership.id}`,
      ]);
      const socialModuleDefaultThread = await this.ensureDefaultThreadForChat({
        socialModuleChatId: socialModuleChat.id,
      });
      return {
        socialModuleChat,
        socialModuleProfileId,
        socialModuleDefaultThread,
      };
    });
  }

  /** Legacy access check for participants and administrators. Settings writes require chatOwnership.assertOwner. */
  async assertSubjectOwnsChat(props: {
    subjectId: string;
    socialModuleChatId: string;
    socialModuleProfileId?: string;
  }) {
    if (props.socialModuleProfileId) {
      return new Membership(this.service).assertProfileCanAccessChat({
        subjectId: props.subjectId,
        profileId: props.socialModuleProfileId,
        chatId: props.socialModuleChatId,
      });
    }
    const chat = await this.service.modules.social.chat.findById({
      id: props.socialModuleChatId,
    });
    if (chat?.variant === "order-support") {
      if (
        !(await this.service.placedOrderSupport.canRead({
          subjectId: props.subjectId,
          chatId: chat.id,
        }))
      ) {
        throw new Error("Not Found error. Order support is unavailable");
      }
      return;
    }
    const socialModuleProfileIds = await this.getSubjectLinkedProfileIds({
      subjectId: props.subjectId,
      requireAny: true,
    });

    const socialModuleProfilesToChats =
      await this.service.modules.social.profilesToChats.find({
        params: {
          filters: {
            and: [
              {
                column: "profileId",
                method: "inArray",
                value: socialModuleProfileIds,
              },
              {
                column: "chatId",
                method: "eq",
                value: props.socialModuleChatId,
              },
            ],
          },
        },
      });

    if (
      !socialModuleProfilesToChats?.some((link) => link.variant !== "hidden")
    ) {
      throw new Error(
        "Authorization error. Requested social-module chat does not belong to subject",
      );
    }
  }

  async resolveSubjectProfileIdInChat(props: {
    subjectId: string;
    socialModuleChatId: string;
  }): Promise<string> {
    const chat = await this.service.modules.social.chat.findById({
      id: props.socialModuleChatId,
    });
    if (chat?.variant === "order-support") {
      const profileId = await this.service.placedOrderSupport.profileIdFor({
        subjectId: props.subjectId,
        chatId: chat.id,
      });
      if (!profileId) {
        throw new Error("Not Found error. Order support is unavailable");
      }
      return profileId;
    }
    const socialModuleProfileIds = await this.getSubjectLinkedProfileIds({
      subjectId: props.subjectId,
      requireAny: true,
    });

    const socialModuleProfilesToChats =
      await this.service.modules.social.profilesToChats.find({
        params: {
          filters: {
            and: [
              {
                column: "profileId",
                method: "inArray",
                value: socialModuleProfileIds,
              },
              {
                column: "chatId",
                method: "eq",
                value: props.socialModuleChatId,
              },
            ],
          },
        },
      });

    const activeLinks = socialModuleProfilesToChats.filter(
      (link) => link.variant !== "hidden",
    );
    if (!activeLinks.length) {
      throw new Error(
        "Authorization error. Requested social-module chat does not belong to subject",
      );
    }

    if (activeLinks.length > 1) {
      throw new Error(
        "Validation error. Subject has multiple profiles in the requested chat",
      );
    }

    const socialModuleProfileId = activeLinks[0]?.profileId;

    if (!socialModuleProfileId) {
      throw new Error(
        "Validation error. Requested chat relation has no socialModuleProfileId",
      );
    }

    return socialModuleProfileId;
  }

  async assertThreadBelongsToChat(props: {
    socialModuleChatId: string;
    socialModuleThreadId: string;
  }) {
    const socialModuleChatsToThreads =
      await this.service.modules.social.chatsToThreads.find({
        params: {
          filters: {
            and: [
              {
                column: "chatId",
                method: "eq",
                value: props.socialModuleChatId,
              },
              {
                column: "threadId",
                method: "eq",
                value: props.socialModuleThreadId,
              },
            ],
          },
        },
      });

    if (
      !socialModuleChatsToThreads?.some((link) => link.variant !== "hidden")
    ) {
      throw new Error(
        "Validation error. Requested thread is not linked to the requested chat",
      );
    }
  }

  async ensureDefaultThreadForChat(props: {
    socialModuleChatId: string;
  }): Promise<ISocialModuleThread> {
    return this.service.repository.withChatSettingsLock(
      props.socialModuleChatId,
      async () => {
        const social = this.service.modules.social;
        const chat = await social.chat.findById({
          id: props.socialModuleChatId,
        });
        if (!chat?.id) {
          throw new Error(
            "Validation error. Requested social-module chat does not exist",
          );
        }
        const existing = await this.findPrimaryThread(chat.id);
        if (existing) {
          return existing;
        }

        try {
          return await withConsistencyTransaction(
            this.service.repository.db,
            async () => {
              const thread = await social.thread.create({
                data: { variant: "default" },
              });
              const placement = await social.chatsToThreads.create({
                data: {
                  chatId: chat.id,
                  threadId: thread.id,
                  variant: "default",
                },
              });
              await new Grants(this.service).newThread(
                chat.id,
                thread.id,
                placement.id,
              );
              return thread;
            },
          );
        } catch (error) {
          if (isUniqueConstraintError(error)) {
            const winner = await this.findPrimaryThread(chat.id);
            if (winner) {
              return winner;
            }
          }
          throw error;
        }
      },
    );
  }

  protected async findPrimaryThread(
    socialModuleChatId: string,
  ): Promise<ISocialModuleThread | undefined> {
    const socialModuleChatsToThreads =
      await this.service.modules.social.chatsToThreads.find({
        params: {
          filters: {
            and: [
              {
                column: "chatId",
                method: "eq",
                value: socialModuleChatId,
              },
            ],
          },
        },
      });

    const linkedThreadIds =
      socialModuleChatsToThreads
        ?.map((socialModuleChatToThread) => {
          return socialModuleChatToThread.threadId;
        })
        .filter((threadId): threadId is string => Boolean(threadId)) || [];

    if (linkedThreadIds.length) {
      const socialModuleThreads = await this.service.modules.social.thread.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: linkedThreadIds,
                },
              ],
            },
          },
        },
      );

      const primarySocialModuleThread =
        selectPrimaryLinkedThread<ISocialModuleThread>({
          socialModuleChatsToThreads: (socialModuleChatsToThreads ?? []).filter(
            ({ variant }) => variant !== "order-support",
          ),
          socialModuleThreads: (socialModuleThreads ?? []).filter(
            ({ variant }) => variant !== "support",
          ),
        });

      if (primarySocialModuleThread) {
        return primarySocialModuleThread;
      }
    }
    return undefined;
  }

  protected async resolvePersonalProfileId(props: {
    subjectId: string;
    requestedSocialModuleProfileId?: string;
  }): Promise<string> {
    const owner = new ProfileOwnership(this.service);
    if (props.requestedSocialModuleProfileId) {
      await owner.assertOwner(
        props.subjectId,
        props.requestedSocialModuleProfileId,
      );
      return props.requestedSocialModuleProfileId;
    }
    const linked = await this.getSubjectLinkedProfileIds({
      subjectId: props.subjectId,
    });
    if (linked.length) {
      const profiles = await this.service.modules.social.profile.find({
        params: {
          filters: {
            and: [
              { column: "id", method: "inArray", value: linked },
              {
                column: "variant",
                method: "inArray",
                value: ["default", "telegram"],
              },
            ],
          },
        },
      });
      const personal = profiles.filter(
        (profile) => profile.variant === "default",
      );
      const candidates = personal.length ? personal : profiles;
      if (candidates.length > 1) {
        throw new Error(
          "Conflict error. Choose one personal profile for the chat",
        );
      }
      if (candidates.length === 1) {
        await owner.assertOwner(props.subjectId, candidates[0].id);
        return candidates[0].id;
      }
    }
    const { profile } = await this.service.socialModuleProfileOwnershipEnsure({
      subjectId: props.subjectId,
    });
    if (profile) return profile.id;
    throw new Error(
      "Not Found error. A personal profile is required for this chat",
    );
  }

  protected async resolveSubjectProfileId(props: {
    subjectId: string;
    requestedSocialModuleProfileId?: string;
    autoBootstrapProfile: boolean;
  }): Promise<string> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    const secretKey = RBAC_SECRET_KEY;
    const linkedProfileIds = await this.getSubjectLinkedProfileIds({
      subjectId: props.subjectId,
    });

    if (props.requestedSocialModuleProfileId) {
      const requestedSocialModuleProfile =
        await this.service.modules.social.profile.findById({
          id: props.requestedSocialModuleProfileId,
        });

      if (!requestedSocialModuleProfile?.id) {
        throw new Error(
          "Not found error. Requested social-module profile not found",
        );
      }

      const hasSubjectProfileRelation = linkedProfileIds.includes(
        props.requestedSocialModuleProfileId,
      );

      if (hasSubjectProfileRelation) {
        return props.requestedSocialModuleProfileId;
      }

      if (!props.autoBootstrapProfile) {
        throw new Error(
          "Authorization error. Requested social-module profile does not belong to subject",
        );
      }

      await subjectsToSocialModuleProfilesApi.create({
        data: {
          subjectId: props.subjectId,
          socialModuleProfileId: props.requestedSocialModuleProfileId,
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": secretKey,
          },
        },
      });

      return props.requestedSocialModuleProfileId;
    }

    if (linkedProfileIds.length) {
      const socialModuleProfiles =
        await this.service.modules.social.profile.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: linkedProfileIds,
                },
              ],
            },
          },
        });

      const existingProfileIds = new Set(
        socialModuleProfiles
          ?.map((socialModuleProfile) => {
            return socialModuleProfile.id;
          })
          .filter((profileId): profileId is string => Boolean(profileId)) || [],
      );

      const firstLinkedExistingProfileId = linkedProfileIds.find(
        (profileId) => {
          return existingProfileIds.has(profileId);
        },
      );

      if (firstLinkedExistingProfileId) {
        return firstLinkedExistingProfileId;
      }
    }

    if (!props.autoBootstrapProfile) {
      throw new Error(
        `Not found error. Requested subject has no social-module profile. subjectId=${props.subjectId}`,
      );
    }

    const socialModuleProfile = await socialModuleProfileApi.create({
      data: {},
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": secretKey,
        },
      },
    });

    await subjectsToSocialModuleProfilesApi.create({
      data: {
        subjectId: props.subjectId,
        socialModuleProfileId: socialModuleProfile.id,
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": secretKey,
        },
      },
    });

    return socialModuleProfile.id;
  }

  protected async getSubjectLinkedProfileIds(props: {
    subjectId: string;
    requireAny?: boolean;
  }): Promise<string[]> {
    const subjectToProfiles =
      await this.service.module.subjectsToSocialModuleProfiles.find({
        params: {
          filters: {
            and: [
              { column: "variant", method: "eq", value: "default" },
              {
                column: "subjectId",
                method: "eq",
                value: props.subjectId,
              },
            ],
          },
        },
      });

    if (props.requireAny && !subjectToProfiles?.length) {
      throw new Error(
        "Not found error. Requested subject has no social-module profile",
      );
    }

    const linkedProfileIds =
      subjectToProfiles
        ?.map((subjectToProfile) => {
          return subjectToProfile.socialModuleProfileId;
        })
        .filter((profileId): profileId is string => Boolean(profileId)) || [];

    if (props.requireAny && !linkedProfileIds.length) {
      throw new Error(
        "Not found error. Requested subject has no social-module profile",
      );
    }

    return linkedProfileIds;
  }
}
