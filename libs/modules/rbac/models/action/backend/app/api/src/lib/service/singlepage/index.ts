import type { IReadProjection } from "@sps/shared-backend-api";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type IQueryBuilderFilter,
} from "@sps/shared-backend-api";
import {
  type ISelectSchema,
  type Table,
} from "@sps/rbac/models/action/backend/repository/database";
import { Repository } from "../../repository";

export interface IConsumeProps {
  id: string;
  data: any;
  filters?: {
    and: IQueryBuilderFilter[];
  };
}

interface IOperationPayload {
  type: string;
}

export interface IOperation<Payload extends IOperationPayload> extends Omit<
  typeof Table.$inferSelect,
  "payload"
> {
  payload: Payload;
}

@injectable()
export class Service extends CRUDService<ISelectSchema> {
  operationProjection(alias: string) {
    return this.repository.operationProjection(
      alias,
    ) as unknown as IReadProjection<ISelectSchema>;
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: ISelectSchema,
  ) {
    if (
      action === "restore" &&
      (record.consumedAt ||
        (record.expiresAt && record.expiresAt.getTime() <= Date.now()) ||
        record.payload?.state === "pending")
    ) {
      throw new Error(
        "Conflict error. This one-time action cannot be reactivated",
      );
    }
  }

  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  /**
   * Claims an action row in one write. Callers that must not act twice on the
   * same row - an OAuth state, an exchange code - pass the "not consumed yet"
   * predicate here instead of reading the row and writing it back.
   */
  async consume(props: IConsumeProps) {
    return this.repository.consumeFirstByField(
      "id",
      props.id,
      props.data,
      props.filters,
    );
  }

  async createOperation<Payload extends IOperationPayload>(input: {
    id: string;
    payload: Payload;
  }): Promise<IOperation<Payload>> {
    const operation = await this.repository.createOperation(input);
    if (!operation) {
      throw new Error("Conflict error. Operation key is unavailable");
    }
    return operation as IOperation<Payload>;
  }

  async findOperation<Payload extends IOperationPayload>(input: {
    id: string;
    type: Payload["type"];
  }): Promise<IOperation<Payload> | undefined> {
    const operation = await this.repository.findOperation(input);
    return operation as IOperation<Payload> | undefined;
  }

  async findOperations<Payload extends IOperationPayload>(input: {
    type: Payload["type"];
    payload?: Partial<Payload>;
    activeOnly?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<IOperation<Payload>[]> {
    const operations = await this.repository.findOperations(input);
    return operations as IOperation<Payload>[];
  }

  async updateOperation<Payload extends IOperationPayload>(input: {
    id: string;
    payload: Payload;
    expiresAt?: Date;
  }): Promise<IOperation<Payload> | undefined> {
    if (
      input.expiresAt !== undefined &&
      !(input.expiresAt.getTime() > Date.now())
    ) {
      throw new Error(
        "Validation error. Operation expiry must be in the future",
      );
    }
    const operation = await this.repository.updateOperation({
      ...input,
      type: input.payload.type,
    });
    return operation as IOperation<Payload> | undefined;
  }

  async retireOperation(input: { id: string; type: string; expiresAt: Date }) {
    if (!Number.isFinite(input.expiresAt.getTime())) {
      throw new Error("Validation error. Invalid operation expiry");
    }
    const operation = await this.repository.updateOperation(input);
    return !!operation;
  }

  async purgeExpired({ now = new Date() }: { now?: Date } = {}) {
    return this.repository.purgeExpired(now);
  }
}
