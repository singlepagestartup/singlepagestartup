import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { createAppAssembly, ExceptionFilter } from "@sps/shared-backend-api";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { App } from "@sps/rbac/backend/app/api/src/lib/app";
import { createServices } from "@sps/rbac/backend/app/api/src/lib/services";
import { setupFinance, verifyCover } from "./finance";
import { createCoverStore, prepareCoverFunnel } from "./funnel";
import { connectAgentProvider } from "../../../test-utils/agent-provider";
import { registerLocalAccount } from "../../../test-utils/registration";

const host = process.env.API_SERVICE_URL || "http://localhost:4000";
const directory = "../../.artifacts/youtube-cover";
const assembly = createAppAssembly();
const subject = createService(assembly);
new App(new ExceptionFilter(), assembly).configureRecordAccess();
async function account() {
  const login = "cover-" + randomUUID() + "@example.test";
  const password = randomUUID() + "aA7!";
  const { jwt } = await registerLocalAccount({
    host,
    data: { login, password },
  });
  const me = await rbacModuleSubjectApi.authenticationMe({
    host,
    options: { headers: { Authorization: "Bearer " + jwt } },
  });
  assert(me?.authenticated);
  return { login, password, jwt, id: me.id };
}
async function checkpoint<T>(step: string, run: () => Promise<T>): Promise<T> {
  const path = directory + "/" + step + ".json";
  const saved = await readFile(path, "utf8").catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    },
  );
  if (saved) return JSON.parse(saved);
  assert.equal(process.argv[2], "create", "Provision the demo first");
  console.info("Running", step);
  const result = await run();
  await writeFile(path, JSON.stringify(result), { mode: 0o600, flag: "wx" });
  return result;
}
async function run() {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (process.argv[2] === "create") {
    const existing = await subject.modules.ecommerce.store.find({});
    assert.equal(
      existing.length,
      0,
      "Provisioning requires an empty commerce installation. Existing stores are never reset by this scenario.",
    );
  }
  const owner = await checkpoint("owner", account);
  const buyer = await checkpoint("buyer", account);
  if (process.argv[2] === "session") {
    const { login, password } = buyer;
    const { jwt } =
      await rbacModuleSubjectApi.authenticationEmailAndPasswordAuthentication({
        host,
        data: { login, password },
      });
    assert(jwt);
    const me = await rbacModuleSubjectApi.authenticationMe({
      host,
      options: { headers: { Authorization: "Bearer " + jwt } },
    });
    assert.equal(me?.id, buyer.id);
    await writeFile(
      directory + "/buyer.json",
      JSON.stringify({ ...buyer, jwt }),
      { mode: 0o600 },
    );
    return;
  }
  const store = await checkpoint("store", () =>
    createCoverStore(subject, owner.id),
  );
  const finance = await checkpoint("finance", () =>
    setupFinance({ host, subject, owner, buyer, storeId: store.id }),
  );
  if (process.argv[2] === "create") {
    const rbac = createServices(assembly);
    const widgets = await rbac.widget.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "eq",
              value: "subject-me-ecommerce-module-token-find",
            },
          ],
        },
      },
    });
    const targets = new Set<string>();
    for (const widget of widgets) {
      const links = await rbac.widgetsToEcommerceModuleWidgets.find({
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: widget.id }],
          },
        },
      });
      for (const link of links) targets.add(link.ecommerceModuleWidgetId);
    }
    for (const widgetId of targets) {
      await subject.modules.ecommerce.widgetsToProducts.create({
        data: {
          widgetId,
          productId: finance.depositProductId,
          variant: "default",
        },
      });
    }
  }
  const funnel = await checkpoint("funnel", () =>
    prepareCoverFunnel(subject, {
      ...finance,
      ownerId: owner.id,
      customerId: buyer.id,
    }),
  );
  if (["attach", "detach"].includes(process.argv[2])) {
    const subjectId = funnel.employeeId;
    const storeId = store.id;
    assert.equal(storeId, funnel.storeId);
    const file = directory + "/test-connection.json";
    const current =
      await subject.module.subjectsToIdentities.providerConnection(subjectId);
    if (process.argv[2] === "attach") {
      const { credential } = await import("./provider");
      assert(
        !current?.active,
        "An agent connection is already active. Refusing to replace it.",
      );
      const created = await connectAgentProvider(
        subject,
        owner.id,
        storeId,
        subjectId,
        credential,
      );
      assert("version" in created);
      const pin = {
        connectionId: created.id,
        expectedVersion: created.version,
      };
      try {
        await writeFile(file, JSON.stringify(pin), { mode: 0o600 });
      } catch (error) {
        await subject.providerConnections.change(owner.id, {
          operation: "revoke",
          storeId,
          subjectId,
          ...pin,
        });
        throw error;
      }
    } else if (current?.active) {
      const pin = JSON.parse(await readFile(file, "utf8"));
      // Leave any replacement or rotation made by the owner intact.
      if (
        current.id === pin.connectionId &&
        current.version === pin.expectedVersion
      ) {
        await subject.providerConnections.change(owner.id, {
          operation: "revoke",
          storeId,
          subjectId,
          connectionId: current.id,
          expectedVersion: current.version,
        });
      }
    }
    return;
  }
  if (process.argv[2] === "create") {
    await writeFile(
      directory + "/accounts.txt",
      [
        "Покупатель",
        buyer.login,
        buyer.password,
        "",
        "Владелец магазина",
        owner.login,
        owner.password,
      ].join("\n"),
      { mode: 0o600 },
    );
  }
  console.log("Ready", store.slug, funnel.productSlug);
  if (["before", "after", "verify", "verify-live"].includes(process.argv[2])) {
    const orderId = process.argv[3];
    assert(orderId);
    const result = await verifyCover({
      paid: process.argv[2] !== "before",
      replay: ["verify", "verify-live"].includes(process.argv[2]),
      downloaded:
        process.argv[2] === "verify-live"
          ? await readFile(process.argv[4])
          : undefined,
      host,
      subject,
      buyer,
      finance,
      orderId,
      workPayoutId: funnel.workPayoutId,
    });
    console.info(
      "Agent payout (USD)",
      result.agentPayUsd,
      "Transfers",
      result.expenseIds.length,
    );
  }
}
run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
