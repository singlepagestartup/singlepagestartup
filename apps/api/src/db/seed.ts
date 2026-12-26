import {
  clearHttpResponseCache,
  consistencyContext,
  withConsistencyTransaction,
  seedRecords,
  type ISeedResult,
  type IDefaultApp,
} from "@sps/shared-backend-api";
import { app as analyticApp } from "@sps/analytic/backend/app/api";
import { app as agentApp } from "@sps/agent/backend/app/api";
import { app as billingApp } from "@sps/billing/backend/app/api";
import { app as blogApp } from "@sps/blog/backend/app/api";
import { app as broadcastApp } from "@sps/broadcast/backend/app/api";
import { app as crmApp } from "@sps/crm/backend/app/api";
import { app as ecommerceApp } from "@sps/ecommerce/backend/app/api";
import { app as fileStorageApp } from "@sps/file-storage/backend/app/api";
import { app as hostApp } from "@sps/host/backend/app/api";
import { app as knowledgeApp } from "@sps/knowledge/backend/app/api";
import { app as notificationApp } from "@sps/notification/backend/app/api";
import { app as socialApp } from "@sps/social/backend/app/api";
import { app as rbacApp } from "@sps/rbac/backend/app/api";
import { app as startupApp } from "@sps/startup/backend/app/api";
import { app as websiteBuilderApp } from "@sps/website-builder/backend/app/api";
import { logger, requestHostRevalidation } from "@sps/backend-utils";

import { exit } from "process";
import { MIDDLEWARE_HTTP_CACHE, RBAC_SECRET_KEY } from "@sps/shared-utils";

import { getDrizzle } from "@sps/shared-backend-database-config";
import { sql } from "drizzle-orm";

export async function applyRecords(directory?: string) {
  return seedRecords(async () => {
    const seeds: ISeedResult[] = [];
    const models: Pick<IDefaultApp, "seed">[] = [
      agentApp,
      broadcastApp,
      hostApp,
      websiteBuilderApp,
      crmApp,
      blogApp,
      notificationApp,
      billingApp,
      ecommerceApp,
      socialApp,
      knowledgeApp,
      fileStorageApp,
      startupApp,
      analyticApp,
    ];
    const relations: Pick<IDefaultApp, "seed">[] = [
      agentApp,
      hostApp,
      broadcastApp,
      websiteBuilderApp,
      notificationApp,
      blogApp,
      crmApp,
      billingApp,
      ecommerceApp,
      knowledgeApp,
      socialApp,
      fileStorageApp,
      startupApp,
      analyticApp,
    ];
    const batches = [
      { type: "model" as const, apps: models },
      { type: "relation" as const, apps: relations },
    ];
    // Host placements need RBAC Widgets before the first relation batch.
    // HTTP permissions can point at those same placements by their local ID.
    const permissions: typeof models = [];
    const grants: typeof relations = [];
    for (const { type, route, app } of rbacApp.apps.apps) {
      if (type === "model") {
        if (route === "/permissions") permissions.push(app);
        else models.push(app);
      } else if (
        route === "/roles-to-permissions" ||
        route === "/permissions-to-billing-module-currencies"
      ) {
        grants.push(app);
      } else {
        relations.push(app);
      }
    }
    batches.push(
      { type: "model", apps: permissions },
      { type: "relation", apps: grants },
    );
    for (const { type, apps } of batches) {
      for (const app of apps) {
        const imported = await app.seed({ type, seeds });
        seeds.push(...(Array.isArray(imported) ? imported : [imported]));
      }
    }
  }, directory);
}

if (import.meta.main)
  (async () => {
    rbacApp.configureRecordAccess();
    const verifyOnly = process.argv.includes("--verify-only");
    const verified = new Error("Roll back seed verification");
    let summary: Awaited<ReturnType<typeof applyRecords>> | undefined;
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database;
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('repository-seed'))`,
      );
      summary = await applyRecords();
      if (verifyOnly) throw verified;
    }).catch((error) => {
      if (error !== verified) throw error;
    });
    logger.info({
      event: verifyOnly ? "api.seed.verified" : "api.seed.complete",
      summary,
    });
    if (verifyOnly) return;

    if (MIDDLEWARE_HTTP_CACHE === "true") {
      try {
        await clearHttpResponseCache();
      } catch {
        logger.warn({ event: "api.seed.http-cache.clear-failed" });
      }
    }

    if (!RBAC_SECRET_KEY) {
      return;
    }

    await requestHostRevalidation({ path: "/", type: "layout" }).catch(
      (error) => {
        logger.error("Host layout invalidation failed", error);
      },
    );
  })()
    .then(() => {
      exit(0);
    })
    .catch((error) => {
      logger.error("api.seed.failed", error);
      exit(1);
    });
