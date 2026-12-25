import type { IRepository } from "@sps/shared-backend-api";
import { maintenanceDelete } from "../../libs/shared/backend/api/src/lib/repository/interface";

/** Only for rows owned by the current test, when rollback is not available. */
export async function purgeFixture(repository: IRepository, id: string) {
  const remove = repository[maintenanceDelete];
  if (!remove) throw new Error("Missing test fixture repository");
  await remove.call(repository, id);
}
