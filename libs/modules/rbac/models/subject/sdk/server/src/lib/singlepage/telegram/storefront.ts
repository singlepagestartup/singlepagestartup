import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
import type {
  IAgentServicesResult,
  TStorefrontDialogTurn,
} from "@sps/rbac/models/subject/sdk/model/src/lib/agent-services";
import {
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";

export type TTelegramStorefrontTurn =
  | Extract<TStorefrontDialogTurn, { kind: "start" }>
  | (Omit<Extract<TStorefrontDialogTurn, { kind: "text" }>, "threadId"> & {
      telegramMessageId: string;
      replyToMessageId?: string;
      replyToCustomerMessageId?: string;
      files?: File[];
    })
  | (Omit<
      Extract<TStorefrontDialogTurn, { kind: "button" }>,
      "threadId" | "messageId"
    > & { telegramMessageId: string });

export async function telegramStorefront(input: {
  fromId: number;
  chatId: number;
  secret: string;
  turn: TTelegramStorefrontTurn;
  host?: string;
}): Promise<IAgentServicesResult> {
  const { fromId, chatId, secret, turn, host = serverHost } = input;
  const body = prepareFormDataToSend({
    data: { ...turn, fromId: String(fromId), chatId: String(chatId) },
  });
  const response = await fetch(host + route + "/telegram/storefront", {
    method: "POST",
    body,
    cache: "no-store",
    headers: { "X-RBAC-SECRET-KEY": secret },
  });
  const json = await responsePipe<{ data: IAgentServicesResult }>({
    res: response,
  });
  return transformResponseItem<IAgentServicesResult>(json);
}
