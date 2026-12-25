import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { CHAT_BUTTON_ACTION_VARIANT } from "@sps/social/models/action/sdk/model/src/lib/chat-action";
import { Repository } from "../../repository";
import { Table } from "@sps/social/models/action/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  // Only an authenticated domain command may record this input. Public CRUD
  // cannot manufacture a click or replace a stored choice on replay.
  recordChatButton(id: string, payload: Record<string, unknown>) {
    return (this.repository as Repository).insertIdentified(
      id,
      CHAT_BUTTON_ACTION_VARIANT,
      payload,
    );
  }

  acknowledgeChatButton(id: string) {
    return (this.repository as Repository).acknowledgeChatButton(id);
  }

  // The domain chooses a stable key so recovery can find the original progress indicator.
  recordExecutionProgress(
    id: string,
    variant: "ai-execution",
    payload: Record<string, unknown>,
  ) {
    return (this.repository as Repository).insertIdentified(
      id,
      variant,
      payload,
    );
  }

  protected override insert(data: Record<string, unknown>) {
    this.assertOrdinary(data);
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    this.assertOrdinary(props.data);
    this.assertOrdinary(await this.findById({ id: props.id }));
    return super.update(props);
  }

  override async delete(props: { id: string }) {
    this.assertOrdinary(await this.findById({ id: props.id }));
    return super.delete(props);
  }

  private assertOrdinary(data: { variant?: unknown } | null) {
    if (data?.variant === CHAT_BUTTON_ACTION_VARIANT)
      throw new Error("Forbidden error. Use the conversation button");
  }

  destroyWithChat(id: string) {
    return (this.repository as Repository).destroyOwned(id, (record) =>
      this.assertOrdinary(record),
    );
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
