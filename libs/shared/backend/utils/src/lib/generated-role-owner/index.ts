import { UUID_VALUE_REGEX } from "@sps/shared-utils";

export function generatedRoleOwner(slug: string) {
  for (const [pattern, route] of [
    [/^subject-(.+)-profiles-owner$/, "/api/rbac/subjects"],
    [/^subject-(.+)$/, "/api/rbac/subjects"],
    [/^social-profile-(.+)-knowledge-owner$/, "/api/social/profiles"],
    [/^order-work-artifact-(.+)$/, "/api/ecommerce/orders"],
    [/^store-employee-chat-(.+)-profile-manager$/, "/api/social/chats"],
  ] as const) {
    const id = pattern.exec(slug)?.[1];
    if (id && UUID_VALUE_REGEX.test(id)) return { id, route };
  }
  return undefined;
}
