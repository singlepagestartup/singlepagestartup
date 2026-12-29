import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import type { Repository } from "../../repository";
import { Table } from "@sps/social/relations/profiles-to-messages/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  markRead(input: { profileId: string; messageId: string }) {
    return (this.repository as Repository).markRead(input);
  }

  protected override insert(data: Record<string, unknown>) {
    this.assertOrdinary(data);
    return this.module.message.recordLink(() => super.insert(data));
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    this.assertOrdinary(props.data);
    await this.assertMutable(props.id);
    return super.update(props);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    row: typeof Table.$inferSelect,
  ) {
    this.assertOrdinary(row);
  }

  private assertOrdinary(data: { variant?: unknown; isRead?: unknown }) {
    if (data.variant === "read" || data.isRead === true) {
      throw new Error("Forbidden error. Use the chat read operation");
    }
  }

  private async assertMutable(id: string) {
    const row = await this.findById({ id });
    if (row) this.assertOrdinary(row);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
