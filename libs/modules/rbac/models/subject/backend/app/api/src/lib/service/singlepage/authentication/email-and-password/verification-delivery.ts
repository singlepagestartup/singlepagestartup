import { randomInt } from "node:crypto";
import type { IQueryBuilderFilter } from "@sps/shared-backend-api";
import type { SubjectServiceDependencies } from "../../index";

export interface IDelivery {
  lockKey: string;
  filters: IQueryBuilderFilter[];
  email: string;
  language?: string;
  purpose?: "registration" | "add-password";
  payload: { type: string };
  activeFields: (
    id: string,
    code: string,
  ) => { codeHash: string; contextHash?: string };
  resendError: (seconds: number) => Error;
  onActivated?: (id: string) => Promise<void>;
}

const lifetimeInSeconds = 600;
const resendInSeconds = 60;

export class Service {
  constructor(
    private readonly service: SubjectServiceDependencies<"repository">,
  ) {}

  private retryAfter(createdAt: Date) {
    const elapsed = Date.now() - new Date(createdAt).getTime();
    return Math.max(0, Math.ceil(resendInSeconds - elapsed / 1000));
  }

  private async reserve(props: IDelivery) {
    const actions = this.service.module.action;
    const [latest] = await actions.find({
      params: {
        filters: {
          and: [
            {
              column: "payload->>type",
              method: "eq",
              value: props.payload.type,
            },
            ...props.filters,
          ],
        },
        orderBy: { and: [{ column: "createdAt", method: "desc" }] },
        limit: 1,
      },
    });
    if (latest) {
      const remaining = this.retryAfter(latest.createdAt);
      if (remaining > 0) throw props.resendError(remaining);
      // A late delivery receipt must never activate an abandoned reservation.
      if (latest.payload?.state === "pending") {
        await actions.delete({ id: latest.id });
      }
    }
    const now = new Date();
    return actions.create({
      data: {
        createdAt: now,
        expiresAt: new Date(now.getTime() + lifetimeInSeconds * 1000),
        payload: { ...props.payload, state: "pending" },
      },
    });
  }

  async issue(props: IDelivery) {
    const actions = this.service.module.action;
    const locked = <T>(run: () => Promise<T>) =>
      this.service.repository.withAuthenticationLocks([props.lockKey], run);
    const { id, createdAt } = await locked(() => this.reserve(props));
    const code = String(randomInt(100000, 1000000));
    // The provider must not hold an open transaction or a database lock.
    try {
      await this.service.modules.notification.notification.sendVerificationCode(
        {
          email: props.email,
          language: props.language,
          expiresInMinutes: lifetimeInSeconds / 60,
          code,
          purpose: props.purpose,
        },
      );
    } catch {
      await locked(async () => {
        const current = await actions.findById({ id });
        if (current?.payload?.state === "pending") await actions.delete({ id });
      });
      throw new Error(
        "Internal error. The verification email could not be sent. Try again.",
      );
    }

    await locked(async () => {
      const now = new Date();
      const active = await actions.consume({
        id,
        data: {
          expiresAt: new Date(now.getTime() + lifetimeInSeconds * 1000),
          payload: {
            ...props.payload,
            state: "active",
            ...props.activeFields(id, code),
          },
        },
        filters: {
          and: [
            {
              column: "payload->>type",
              method: "eq",
              value: props.payload.type,
            },
            { column: "payload->>state", method: "eq", value: "pending" },
            { column: "expiresAt", method: "gt", value: now.toISOString() },
          ],
        },
      });
      if (!active)
        throw new Error(
          "Validation error. This verification request expired. Request a new code.",
        );
      await props.onActivated?.(id);
    });
    return {
      challengeId: id,
      expiresInSeconds: lifetimeInSeconds,
      retryAfterSeconds: this.retryAfter(createdAt),
    };
  }
}
