import * as path from "path";
import * as fs from "fs";
import type { IProvider } from "../interface";

// Register cleanup at publication time, before any subsequent fsync can fail.
// An identical EEXIST retry must never acquire ownership of the original file.
export async function linkStoredFile(
  temporary: string,
  destination: string,
  onCreate?: (undo: () => Promise<void>) => void,
) {
  const identity = onCreate
    ? await fs.promises.lstat(temporary, { bigint: true })
    : undefined;
  await fs.promises.link(temporary, destination);
  if (!identity || !onCreate) return;
  onCreate(async () => {
    try {
      const current = await fs.promises.lstat(destination, { bigint: true });
      // A replacement or an in-place edit after publication belongs to a later writer.
      if (
        current.dev === identity.dev &&
        current.ino === identity.ino &&
        current.size === identity.size &&
        current.mtimeNs === identity.mtimeNs
      )
        await fs.promises.unlink(destination);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  });
}

export class Provider implements IProvider {
  folder: string;
  filesPath: string;
  baseUrl: string;

  constructor(props: { folder: string }) {
    const root = process.cwd();
    const storagePath = "public";

    this.folder = props.folder;
    const filesPath = path.join(root, storagePath, this.folder);
    this.filesPath = filesPath;
    this.baseUrl = this.folder;
  }

  async connect(): Promise<void> {
    return;
  }

  async uploadFile(props: {
    file: Buffer | Blob;
    options?: any;
  }): Promise<string> {
    const extension = (props.file as File).name.split(".").pop();

    if (!extension) {
      throw new Error("Validation error. Invalid file extension");
    }

    const fileName = props.options?.fileName ?? crypto.randomUUID();

    await fs.promises.mkdir(this.filesPath, { recursive: true });

    const filePath = path.join(this.filesPath, fileName + "." + extension);

    const buffer = await (props.file as File).arrayBuffer();

    await fs.promises.writeFile(filePath, Buffer.from(buffer), { flag: "wx" });

    const createdFileUrl = path.join(
      "/",
      this.baseUrl,
      fileName + "." + extension,
    );

    return createdFileUrl;
  }

  async getFile(props: { name: string }): Promise<Buffer | Blob | null> {
    try {
      const directory = await fs.promises.realpath(this.filesPath);
      const filePath = await fs.promises.realpath(
        path.join(directory, props.name),
      );
      if (!filePath.startsWith(directory + path.sep)) {
        return null;
      }
      return await fs.promises.readFile(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async deleteFile(props: { name: string }): Promise<void> {
    const filePath = path.join(this.filesPath, props.name);

    await fs.promises.rm(filePath, { force: true });
  }
}
