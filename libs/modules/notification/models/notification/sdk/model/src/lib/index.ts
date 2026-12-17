export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/notification/models/notification/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/notification/notifications";
export const variants = ["hidden", "default"];
export const methods = ["email"];
export const statuses = [
  "new",
  "sent",
  "read",
  "error",
  "cancelled",
  "requires_reconciliation",
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

export const telegramNotificationReplyIdsKey = "telegramReplyMessageIds";

export function telegramNotificationIncludesReplyId(
  notification: {
    sourceSystemId?: string | null;
    data?: Record<string, unknown> | null;
  },
  messageId: string,
) {
  const replies = notification.data?.[telegramNotificationReplyIdsKey];
  return (
    notification.sourceSystemId === messageId ||
    (Array.isArray(replies) && replies.includes(messageId))
  );
}
