import type { Service as Files } from "../index";

/** Both the exact stream Permission and a readable File record are required. */
export class Service {
  constructor(protected readonly files: Files) {}
  async execute(id: string, request: Request) {
    const metadata = await this.files.findReadableMetadata(id);
    if (metadata?.variant !== "publication-protected")
      throw new Error("Not Found error. File not found");
    return this.files.privateContentResponse({
      id,
      variant: "publication-protected",
      request,
    });
  }
}
