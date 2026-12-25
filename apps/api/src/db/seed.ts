import {
  clearHttpResponseCache,
  defaultAppAssembly,
  consistencyContext,
  withConsistencyTransaction,
  importRecordSnapshot,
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
import { createService as createFileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/bootstrap";

export async function applyRecords(full: boolean) {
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
  if (!full) {
    models.splice(11, 0, rbacApp);
    relations.splice(11, 0, rbacApp);
  }
  const batches = [
    { type: "model" as const, apps: models },
    { type: "relation" as const, apps: relations },
  ];
  if (full) {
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
  }
  for (const { type, apps } of batches) {
    for (const app of apps) {
      const imported = await app.seed({ type, seeds });
      seeds.push(...(Array.isArray(imported) ? imported : [imported]));
    }
  }
}

if (import.meta.main)
  (async () => {
    rbacApp.configureRecordAccess();
    const directory = process.env.SEED_SNAPSHOT_DIR;
    const release = process.env.SEED_SNAPSHOT_RELEASE;
    const verifyOnly = process.argv.includes("--verify-only");
    if (directory || release || verifyOnly) {
      if (!directory || !release) {
        throw new Error(
          "Both SEED_SNAPSHOT_DIR and SEED_SNAPSHOT_RELEASE are required",
        );
      }
      const files = createFileService(defaultAppAssembly);
      const verified = new Error("Roll back snapshot verification");
      let summary: Awaited<ReturnType<typeof importRecordSnapshot>> | undefined;
      await withConsistencyTransaction(getDrizzle({}), async () => {
        const tx = consistencyContext.getStore()!.database;
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext('snapshot-import'))`,
        );
        summary = await importRecordSnapshot({
          directory,
          release,
          files: files.repository.configuration.repository.seed.active
            ? (dir, rows) => files.importSnapshotFiles(dir, rows)
            : undefined,
          seed: () => applyRecords(true),
        });
        if (verifyOnly) throw verified;
      }).catch((error) => {
        if (error !== verified) throw error;
      });
      logger.info({
        event: verifyOnly ? "api.seed.verified" : "api.seed.complete",
        release,
        summary,
      });
      if (verifyOnly) return;
    } else {
      await applyRecords(false);
    }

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
