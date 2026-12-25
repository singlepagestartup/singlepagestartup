import { homedir } from "node:os";
import { join } from "node:path";
import { exit } from "node:process";
import { logger } from "@sps/backend-utils";
import {
  defaultAppAssembly,
  exportRecordSnapshot,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { createService as createFileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/bootstrap";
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

export async function dump() {
  rbacApp.configureRecordAccess();
  const source = process.env.SNAPSHOT_SOURCE || process.env.DATABASE_NAME;
  if (!source || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(source)) {
    throw new Error("Missing or invalid snapshot source");
  }
  const modules = [
    broadcastApp,
    fileStorageApp,
    websiteBuilderApp,
    crmApp,
    blogApp,
    billingApp,
    ecommerceApp,
    notificationApp,
    startupApp,
    rbacApp,
    socialApp,
    knowledgeApp,
    hostApp,
    agentApp,
    analyticApp,
  ];
  const files = createFileService(defaultAppAssembly);
  const manifest = await withConsistencySnapshot(() =>
    exportRecordSnapshot({
      directory:
        process.env.DUMP_SNAPSHOT_DIR ||
        join(
          homedir(),
          ".local",
          "state",
          "sps",
          process.env.DATABASE_NAME || source,
          "snapshot",
        ),
      source,
      publishPublic: process.env.DUMP_PUBLIC !== "false",
      files: files.repository.configuration.repository.dump.active
        ? (dir, rows) => files.exportSnapshotFiles(dir, rows)
        : undefined,
      dump: async () => {
        for (const type of ["model", "relation"] as const) {
          for (const app of modules) {
            await app.dump({ type, dumps: [] });
          }
        }
      },
    }),
  );
  logger.info({
    event: "api.dump.complete",
    release: manifest.release,
    entities: Object.keys(manifest.entities).length,
  });
  return manifest;
}

if (import.meta.main)
  dump()
    .then(() => exit(0))
    .catch((error) => {
      logger.error("api.dump.failed", error);
      exit(1);
    });
