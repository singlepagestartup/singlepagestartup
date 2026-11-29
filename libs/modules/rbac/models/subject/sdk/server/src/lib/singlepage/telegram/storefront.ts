import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
import type {
  IAgentServicesCatalog,
  IAgentServicesConversation,
  IAgentServicesConversations,
  IAgentServicesResult,
  TAgentServicesCommand,
} from "@sps/rbac/models/subject/sdk/model/src/lib/agent-services";
import {
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";

type TOperation = keyof IOperations;

interface IOperations {
  catalog: { action: "catalog" };
  conversations: { action: "conversations" };
  command: {
    action: "command";
    command: Exclude<
      TAgentServicesCommand,
      { operation: "order-recommendation" }
    >;
  };
  "order-recommendation": {
    action: "order-recommendation";
    productId: string;
    telegramMessageId: string;
  };
  message: {
    action: "message";
    text: string;
    messageId: string;
    replyToMessageId?: string;
    replyToCustomerMessageId?: string;
    files?: File[];
  };
}

interface IResults {
  catalog: IAgentServicesCatalog;
  conversations: IAgentServicesConversations;
  command: IAgentServicesResult;
  "order-recommendation": IAgentServicesResult;
  message: {
    selected?: IAgentServicesConversation;
    staleReply?: boolean;
    duplicate?: boolean;
    consultationTextOnly?: boolean;
  };
}

export async function telegramStorefront<T extends TOperation>(input: {
  fromId: number;
  chatId: number;
  secret: string;
  operation: IOperations[T] & { action: T };
  host?: string;
}): Promise<IResults[T]> {
  const { fromId, chatId, secret, operation, host = serverHost } = input;
  const body = prepareFormDataToSend({
    data: { ...operation, fromId: String(fromId), chatId: String(chatId) },
  });
  const response = await fetch(host + route + "/telegram/storefront", {
    method: "POST",
    body,
    cache: "no-store",
    headers: { "X-RBAC-SECRET-KEY": secret },
  });
  const json = await responsePipe<{ data: IResults[T] }>({ res: response });
  return transformResponseItem<IResults[T]>(json);
}
