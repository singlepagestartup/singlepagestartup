import { withConsistencyTransaction } from "@sps/shared-backend-api";
import type { IModel as Chat } from "@sps/social/models/chat/sdk/model";
import type { Service as SubjectService } from "../../../index";
import { Service as Grants } from "../../../../startup/social-module/chat/grants";

export class Service {
  constructor(private readonly subject: SubjectService) {}

  async ownerMembership(subjectId: string, chatId: string) {
    const [owner] = await this.subject.module.subjectsToSocialModuleChats.find({
      params: {
        filters: {
          and: [
            { column: "subjectId", method: "eq", value: subjectId },
            { column: "socialModuleChatId", method: "eq", value: chatId },
            { column: "variant", method: "eq", value: "owner" },
          ],
        },
      },
    });
    return owner?.variant === "owner"
      ? ({ variant: owner.variant } as const)
      : undefined;
  }

  async isOwner(subjectId: string, chatId: string) {
    return Boolean(await this.ownerMembership(subjectId, chatId));
  }

  async assertOwner(subjectId: string, chatId: string) {
    if (!(await this.isOwner(subjectId, chatId))) {
      throw new Error(
        "Forbidden error. Only the chat owner can manage this chat",
      );
    }
  }

  create(subjectId: string, data: Partial<Chat>) {
    return withConsistencyTransaction(this.subject.repository.db, async () => {
      const chat = await this.subject.modules.social.chat.create({ data });
      await this.subject.module.subjectsToSocialModuleChats.create({
        data: { subjectId, socialModuleChatId: chat.id, variant: "owner" },
      });
      await new Grants(this.subject).owner(subjectId, chat.id);
      return chat;
    });
  }
}
