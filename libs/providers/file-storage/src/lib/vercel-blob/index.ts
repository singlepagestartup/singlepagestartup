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

  async getFile(props: { name: string }): Promise<Buffer | Blob | null> {
    const result = await this.client.get({
      prefix: this.folder + "/",
    });

    const blob = result.blobs.find(async (blob) => {
      if (blob.pathname.includes(props.name)) {
        return blob;
      }

      return;
    });

    if (!blob) {
      return null;
    }

    const file = await fetch(blob.downloadUrl).then((res) => {
      return res.blob();
    });

    return file;
  }

  async deleteFile(props: {
    name: string;
    expectedUrl?: string;
  }): Promise<void> {
    const pathname = `${this.folder}/${props.name}`;
    const result = await this.client.get({
      prefix: pathname,
    });

    const blob = result.blobs.find(
      (blob) =>
        blob.pathname === pathname &&
        (!props.expectedUrl || blob.url === props.expectedUrl),
    );

    if (!blob) {
      return;
    }

    await this.client.delete(blob.url);
  }
}
