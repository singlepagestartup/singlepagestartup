export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/social/relations/profiles-to-file-storage-module-files/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/social/profiles-to-file-storage-module-files";
export const profileAvatarVariant = "avatar";
export const profileAvatarHistoryVariant = "avatar-history";
export const variants = [
  "default",
  "hidden",
  profileAvatarVariant,
  profileAvatarHistoryVariant,
];

export function selectProfileAvatarRelation<T extends { variant?: string }>(
  links: T[],
) {
  const active = links.find((link) => link.variant === profileAvatarVariant);
  if (
    active ||
    links.some((link) => link.variant === profileAvatarHistoryVariant)
  ) {
    return active;
  }
  return links.find(
    (link) => !link.variant || ["default", "hidden"].includes(link.variant),
  );
}
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
