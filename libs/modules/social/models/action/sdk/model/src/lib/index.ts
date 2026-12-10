export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/social/models/action/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/social/actions";
export const variants = [
  "hidden",
  "default",
  "ai-execution",
  "typing",
] as const;
export const query = {};
export {
  CHAT_BUTTON_ACTION_VARIANT,
  CHAT_TYPING_TTL_MS,
  type IChatAction,
} from "./chat-action";
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
