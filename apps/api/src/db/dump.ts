import { exit } from "node:process";
import { logger } from "@sps/backend-utils";
import { dumpRecords, withConsistencySnapshot } from "@sps/shared-backend-api";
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

export async function dump(directory?: string) {
  rbacApp.configureRecordAccess();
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
  const result = await withConsistencySnapshot(() =>
    dumpRecords(async () => {
      for (const type of ["model", "relation"] as const) {
        for (const app of modules) await app.dump({ type, dumps: [] });
      }
    }, directory),
  );
  logger.info({
    event: "api.dump.complete",
    entities: Object.keys(result.entities).length,
  });
  return result;
}

if (import.meta.main)
  dump()
    .then(() => exit(0))
    .catch((error) => {
      logger.error("api.dump.failed", error);
      exit(1);
    });
