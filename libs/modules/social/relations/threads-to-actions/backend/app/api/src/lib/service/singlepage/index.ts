import { createService as createProfileActions } from "@sps/social/relations/profiles-to-actions/backend/app/api/src/lib/bootstrap";
import { and, eq } from "drizzle-orm";
import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/threads-to-actions/backend/repository/database";

import type { IModel as Action } from "@sps/social/models/action/sdk/model";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  withTypingAction<T>(
    threadId: string,
    profileId: string,
    operation: (action: Action | null) => Promise<T>,
  ) {
    const owner = this.repository as Repository;
    return owner.inTransaction(async () => {
      await owner.lockTyping(threadId, profileId);
      const thread = this.readProjection("typing_threads");
      const profile = createProfileActions(this.appAssembly).readProjection(
        "typing_profiles",
      );
      const action = this.module.action.readProjection("typing_actions");
      await thread.track({
        and: [{ column: "threadId", method: "eq", value: threadId }],
      });
      await profile.track({
        and: [{ column: "profileId", method: "eq", value: profileId }],
      });
      await action.track({
        and: [{ column: "variant", method: "eq", value: "typing" }],
      });
      const [row] = await this.readQueries
        .select()
        .from(action.records)
        .innerJoin(
          thread.records,
          eq(thread.records.actionId, action.records.id),
        )
        .innerJoin(
          profile.records,
          eq(profile.records.actionId, action.records.id),
        )
        .where(
          and(
            eq(action.records.variant, "typing"),
            eq(thread.records.threadId, threadId),
            eq(profile.records.profileId, profileId),
          ),
        )
        .limit(1);
      return operation(row?.typing_actions ?? null);
    });
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
