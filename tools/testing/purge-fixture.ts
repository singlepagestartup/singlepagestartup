import type { Service as FileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";
import type { IRepository } from "@sps/shared-backend-api";
import { maintenanceDelete } from "../../libs/shared/backend/api/src/lib/repository/interface";

/** Only for rows owned by the current test, when rollback is not available. */
export async function purgeFixture(repository: IRepository, id: string) {
  const remove = repository[maintenanceDelete];
  if (!remove) throw new Error("Missing test fixture repository");
  await remove.call(repository, id);
}

export async function purgePrivateFileFixture(
  files: FileService,
  { id, variant }: { id: string; variant?: string },
) {
  await files.repository.withFileLock(id, async (file) => {
    if (!file?.privateDigest || (variant && file.variant !== variant)) return;
    const archived = file.deletedAt ? file : await files.delete({ id });
    await files.destroy({
      id,
      deletedAt: archived.deletedAt!.toISOString(),
      confirm: true,
    });
  });
}
