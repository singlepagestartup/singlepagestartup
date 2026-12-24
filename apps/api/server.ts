import "./env";
import { serve } from "bun";
import { websocket } from "@hono/bun";
import { app, consistencyMiddleware } from "./app";
import { assertApplicationDatabaseRole } from "@sps/shared-backend-database-config";
import { startPageSearch } from "@sps/host/models/page/backend/app/api/src/lib/bootstrap";
import {
  API_MAX_REQUEST_BODY_BYTES,
  API_SECRET_STRENGTH,
  API_SERVICE_PORT,
  HOST_SERVICE_REVALIDATION_SECRET,
  assessSecrets,
  formatSecretAssessment,
  isFatalSecretAssessment,
} from "@sps/shared-utils";

if (
  !HOST_SERVICE_REVALIDATION_SECRET ||
  /\s|^X{64}$/.test(HOST_SERVICE_REVALIDATION_SECRET)
) {
  throw new Error(
    "Set HOST_SERVICE_REVALIDATION_SECRET to the same nonempty value without whitespace on API and Host.",
  );
}

const secretFindings = assessSecrets(process.env).filter(
  (assessment) => assessment.verdict !== "ok",
);

for (const finding of secretFindings) {
  console.warn(`[secret-strength] ${formatSecretAssessment(finding)}`);
}

const fatalSecretFindings = secretFindings.filter(isFatalSecretAssessment);

if (fatalSecretFindings.length > 0) {
  if (API_SECRET_STRENGTH === "report") {
    console.warn(
      "[secret-strength] Starting anyway because API_SECRET_STRENGTH=report. " +
        "This deployment is running on an authorization secret that can be " +
        "found offline. See tools/deployer/README.md for the rotation steps.",
    );
  } else {
    console.error(
      "[secret-strength] Refusing to start. Rotate the values listed above, " +
        "as described in tools/deployer/README.md. Set API_SECRET_STRENGTH=report " +
        "to start anyway while a rotation is scheduled.",
    );
    process.exit(1);
  }
}

await assertApplicationDatabaseRole();
await consistencyMiddleware.start();

serve({
  fetch: app.fetch,
  port: API_SERVICE_PORT,
  hostname: process.env["API_SERVICE_BIND_HOST"] || undefined,
  websocket,
  idleTimeout: 0,
  maxRequestBodySize: API_MAX_REQUEST_BODY_BYTES,
});

startPageSearch();
