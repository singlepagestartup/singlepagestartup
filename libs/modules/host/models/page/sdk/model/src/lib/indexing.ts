import { INDEXNOW_BATCH_SIZE } from "@sps/shared-utils";
import { z } from "zod";

export const indexingRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check") }).strict(),
  z.object({ action: z.literal("scan") }).strict(),
  z
    .object({
      action: z.literal("pages"),
      query: z.string().max(2048),
      offset: z.number().int().min(0).max(10000000),
    })
    .strict(),
  z
    .object({
      action: z.literal("submit"),
      urls: z.array(z.string().url().max(2048)).min(1).max(INDEXNOW_BATCH_SIZE),
    })
    .strict(),
]);

export type IIndexingRequest = z.infer<typeof indexingRequestSchema>;
export type IDnsStatus =
  "unconfigured" | "incomplete" | "found" | "missing" | "unavailable";
export interface IIndexingCheck {
  origin: string;
  dns: Record<"google" | "bing" | "yandex", IDnsStatus>;
  key: "disabled" | "unconfigured" | "invalid" | "unavailable" | "verified";
  scan: IIndexingScan;
}
export interface IIndexingScan {
  status: "idle" | "disabled" | "waiting" | "running" | "complete" | "failed";
  automatic: boolean;
  baseline: boolean;
  total: number;
  read: number;
  created: number;
  changed: number;
  skipped: number;
  submitted: number;
  pending: number;
  pendingUrls: string[];
  completedAt?: string;
  retryAt?: string;
  error?: string;
}
export interface IIndexingPages {
  urls: string[];
  total: number;
}
export interface IIndexingSubmission {
  key: IIndexingCheck["key"];
  busy?: boolean;
  /** Delivery is deferred until this timestamp. An absent status means no POST was attempted. */
  retryAt?: string;
  skipped: {
    url: string;
    reason: "excluded" | "unavailable" | "noindex" | "canonical";
  }[];
  submitted: string[];
  /** Zero means the provider response is unknown. An absent status means no POST. */
  status?: number;
}
