import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/messages-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const { messageId, evidence, ...detail } = input.detail ?? {};
    const evidenceId =
      evidence?.kind === "message" &&
      (evidence.messageId === messageId ||
        input.evidenceReference === "message")
        ? evidence.messageId
        : undefined;
    if (!messageId && !evidenceId) return { data: input };
    const cause =
      input.causeId && [messageId, evidenceId].includes(input.causeId)
        ? input.causeId
        : undefined;
    const references = [
      { messageId, variant: "source" },
      { messageId: evidenceId, variant: "evidence" },
      { messageId: cause, variant: "cause" },
    ];
    return {
      data: {
        ...input,
        ...(cause && { causeId: null }),
        detail: {
          ...detail,
          ...(evidence && {
            evidence: evidenceId ? { kind: "message" as const } : evidence,
          }),
        },
      },
      attach: async (eventId: string) => {
        for (const reference of references) {
          if (reference.messageId)
            await this.create({
              data: {
                crmModuleTaskStageId: eventId,
                variant: reference.variant,
                messageId: reference.messageId,
              },
            });
        }
      },
    };
  }

  async read(eventIds: string[]) {
    const values = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return values;
    const links = await this.find({
      params: {
        filters: {
          and: [
            {
              column: "crmModuleTaskStageId",
              method: "inArray",
              value: eventIds,
            },
          ],
        },
      },
    });
    for (const { crmModuleTaskStageId: id, messageId, variant } of links) {
      const current = values.get(id) ?? { detail: {} };
      if (variant === "cause") current.causeId = messageId;
      if (variant === "source")
        current.detail = { ...current.detail, messageId };
      if (variant === "evidence")
        current.detail = {
          ...current.detail,
          evidence: { kind: "message", messageId },
        };
      values.set(id, current);
    }
    return values;
  }

  async eventsForMessages(messageIds: string[]) {
    if (!messageIds.length) return [];
    const rows = await this.find({
      params: {
        filters: {
          and: [
            { column: "messageId", method: "inArray", value: messageIds },
            { column: "variant", method: "eq", value: "source" },
          ],
        },
      },
    });
    return rows.map(({ crmModuleTaskStageId }) => crmModuleTaskStageId);
  }
}
