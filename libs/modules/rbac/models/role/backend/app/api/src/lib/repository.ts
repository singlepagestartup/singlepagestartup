import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/role/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  // Seed matches roles by slug. These generated slugs embed the ID of a
  // Subject, Profile, Order or Chat that the shared seed never transfers.
  static installationRole({
    slug,
    variant,
  }: Pick<typeof Table.$inferSelect, "slug" | "variant">) {
    if (variant === "personal") {
      return true;
    }
    const local =
      /^subject-(.+)-profiles-owner$/.exec(slug) ??
      /^social-profile-(.+)-knowledge-owner$/.exec(slug) ??
      /^order-work-artifact-(.+)$/.exec(slug) ??
      /^store-employee-chat-(.+)-profile-manager$/.exec(slug);
    return local !== null && UUID_VALUE_REGEX.test(local[1]);
  }

  static async installationRoleIds(db: Repository["db"]) {
    const roles = await db
      .select({ id: Table.id, slug: Table.slug, variant: Table.variant })
      .from(Table);
    return new Set(
      roles.filter(Repository.installationRole).map((row) => row.id),
    );
  }

  protected override async selectDumpRecords(
    rows: (typeof Table.$inferSelect)[],
  ) {
    return rows.filter((row) => !Repository.installationRole(row));
  }
}
