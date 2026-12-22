import { BLOB_READ_WRITE_TOKEN } from "@sps/shared-utils";
import { IProvider, UploadRejected } from "../interface";
import {
  BlobAccessError,
  BlobClientTokenExpiredError,
  BlobServiceRateLimited,
  BlobStoreNotFoundError,
  BlobStoreSuspendedError,
  del,
  list,
  put,
} from "@vercel/blob";

export class Provider implements IProvider {
  folder: string;
  client: {
    put: typeof put;
    delete: typeof del;
    get: typeof list;
  };

  constructor(props: { folder: string }) {
    this.folder = props.folder;
    this.client = {
      put,
      delete: del,
      get: list,
    };
  }

  async connect(): Promise<void> {
    if (!BLOB_READ_WRITE_TOKEN) {
      throw new Error(
        "Configuration error. BLOB_READ_WRITE_TOKEN is not defined",
      );
    }

    return;
  }

  async uploadFile(props: {
    file: Buffer | Blob;
    options?: {
      multipart?: boolean;
      fileName?: string;
    };
  }): Promise<string> {
    const extension = (props.file as File).name.split(".").pop();

    if (!extension) {
      throw new Error("Validation error. Invalid file extension");
    }

    const fileName = props.options?.fileName ?? crypto.randomUUID();

    try {
      const result = await this.client.put(
        `${this.folder}/${fileName}.${extension}`,
        props.file,
        {
          access: "public",
          addRandomSuffix: false,
          allowOverwrite: false,
          multipart: props.options?.multipart || false,
        },
      );

      return result.url;
    } catch (error) {
      if (
        error instanceof BlobAccessError ||
        error instanceof BlobClientTokenExpiredError ||
        error instanceof BlobServiceRateLimited ||
        error instanceof BlobStoreNotFoundError ||
        error instanceof BlobStoreSuspendedError
      ) {
        throw new UploadRejected("Blob storage rejected the file upload");
      }
      throw error;
    }
  }

  private async findFile(name: string) {
    const pathname = `${this.folder}/${name}`;
    const result = await this.client.get({ prefix: pathname });
    return result.blobs.find((blob) => blob.pathname === pathname);
  }

  async getFile(props: { name: string }): Promise<Buffer | Blob | null> {
    const blob = await this.findFile(props.name);

    if (!blob) {
      return null;
    }

    const response = await fetch(blob.downloadUrl);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Blob download failed (HTTP ${response.status})`);
    }
    return response.blob();
  }

  async deleteFile(props: {
    name: string;
    expectedUrl?: string;
  }): Promise<void> {
    const blob = await this.findFile(props.name);
    if (!blob || (props.expectedUrl && blob.url !== props.expectedUrl)) {
      return;
    }

    await this.client.delete(blob.url);
  }
}
