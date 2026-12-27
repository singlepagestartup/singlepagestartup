import { consistencyContext, recipientSockets } from "@sps/shared-backend-api";
import type { SubjectServiceDependencies } from "../../index";

interface IThreadPresence {
  subjectId: string;
  profileId: string;
  chatId: string;
  threadId: string;
  sharedTaskId?: string;
}

export class Service {
  constructor(
    private readonly subject: SubjectServiceDependencies<
      "chatHistoryRead" | "repository" | "crmWorkspace"
    >,
    private readonly sockets = recipientSockets,
  ) {}

  async forThread(scope: IThreadPresence): Promise<Record<string, boolean>> {
    // WebSocket availability has no database version that could validate a cached response.
    const context = consistencyContext.getStore();
    if (context) context.complete = false;
    let allowedProfiles: string[] | undefined;
    if (scope.sharedTaskId) {
      const task = await this.subject.modules.crm.task.findById({
        id: scope.sharedTaskId,
      });
      if (!task)
        throw new Error("Not Found error. This discussion is unavailable");
      allowedProfiles = [
        scope.profileId,
        ...(await this.subject.crmWorkspace.chatSettings.protectedProfiles(
          task,
          scope.chatId,
        )),
      ];
    }
    const members = await this.subject.chatHistoryRead.threadPresenceMembers(
      scope,
      allowedProfiles,
    );
    const online = await this.sockets.online(
      members.map((member) => member.subjectId),
    );
    const result: Record<string, boolean> = {};
    for (const { subjectId, profileId } of members)
      result[profileId] ||= online.has(subjectId);
    return result;
  }
}
