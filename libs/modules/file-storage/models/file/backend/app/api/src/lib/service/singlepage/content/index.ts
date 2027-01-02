import { recordAccess, withRecordReadScope } from "@sps/shared-backend-api";
import {
  fileContentPath,
  route,
} from "@sps/file-storage/models/file/sdk/model";
import type { Service as Files } from "../index";

/** A general content route grant cannot expose bytes kept in private storage. */
export class Service {
  constructor(protected readonly files: Files) {}

  async readSharedContent(id: string, request: Request) {
    const assembly = this.files.repository.appAssembly;
    const metadata = await withRecordReadScope(
      route,
      undefined,
      () => this.files.findReadableMetadata(id),
      true,
      assembly,
    );
    if (
      metadata?.variant !== "publication-protected" ||
      !(await recordAccess(assembly).hasPublicRead?.(
        fileContentPath(id),
        request.method,
      ))
    )
      throw new Error("Not Found error. File not found");
    return this.files.privateContentResponse({
      id,
      variant: "publication-protected",
      request,
    });
  }
}
