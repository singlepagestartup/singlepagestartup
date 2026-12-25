import { createModule } from "../module";
import { createModules } from "@sps/social/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/social/models/thread/backend/repository/database";
import { Repository } from "../../repository";
import type { IThreadMetadataNamespaceUpdate } from "@sps/social/models/thread/sdk/model";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  destroyWithChat(id: string) {
    return (this.repository as Repository).destroyOwned(id);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  replaceTitle(
    id: string,
    previous: string | null,
    title: string,
    attempt?: Record<string, unknown>,
  ) {
    if (attempt) {
      return (this.repository as Repository).updateMetadataNamespace(
        {
          id,
          namespace: "automaticTitle",
          expectedValue: attempt,
          value: { state: "complete" },
        },
        { previous, title },
      );
    }
    return (this.repository as Repository).consumeFirstByField(
      "id",
      id,
      { title },
      {
        and: [
          previous === null
            ? { column: "title", method: "isNull", value: null }
            : { column: "title", method: "eq", value: previous },
        ],
      },
    );
  }

  async updateMetadataNamespace(
    props: IThreadMetadataNamespaceUpdate & { id: string },
  ) {
    return (this.repository as Repository).updateMetadataNamespace(props);
  }

  async update(props: { id: string; data: any }) {
    if (
      Object.prototype.hasOwnProperty.call(
        props.data,
        "metadataNamespaceUpdate",
      )
    ) {
      if (Object.keys(props.data).length !== 1)
        throw new Error(
          "Validation error. A metadata namespace update cannot include other fields",
        );
      const input = props.data.metadataNamespaceUpdate;
      if (
        !input ||
        typeof input.namespace !== "string" ||
        !Object.prototype.hasOwnProperty.call(input, "expectedValue") ||
        !Object.prototype.hasOwnProperty.call(input, "value")
      )
        throw new Error("Validation error. Invalid metadata namespace update");
      return this.updateMetadataNamespace({ ...input, id: props.id });
    }
    return super.update(props);
  }
}
