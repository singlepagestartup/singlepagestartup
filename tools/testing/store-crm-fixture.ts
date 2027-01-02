import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { eq, sql } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { API_SERVICE_URL, RBAC_JWT_SECRET } from "@sps/shared-utils";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { route as ecommerceModuleStoreRoute } from "@sps/ecommerce/models/store/sdk/model";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as rbacModuleSubjectsToEcommerceModuleStoresApi } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/server";
import {
  cleanAccount,
  cleanWallet,
  purgeFixtureRecord,
} from "./browser-cleanup";
import { makeAccount } from "./wallet-deposit-fixture";

function by(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}

// Change membership only after the actual HTTP request is waiting for our lock.
async function waitForWriter() {
  const tx = consistencyContext.getStore()!.database;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const [row] = await tx.execute(sql`
      select exists (
        select 1 from pg_locks
        where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))
      ) as waiting`);
    if (row.waiting) return;
    await delay(25);
  }
  throw new Error("No write waited on the CRM fixture lock");
}

export async function createCrmStore(host: string) {
  if (
    API_SERVICE_URL !== host ||
    !RBAC_JWT_SECRET ||
    !["localhost", "127.0.0.1"].includes(process.env.DATABASE_HOST ?? "")
  ) {
    throw new Error(
      "CRM fixtures require the local test API, development database and JWT configuration",
    );
  }
  const secret = RBAC_JWT_SECRET;
  const db = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const { billing, ecommerce, social, crm } = subjects.modules;
  const {
    role,
    subjectsToEcommerceModuleStores: members,
    subjectsToSocialModuleProfiles: profiles,
  } = subjects.module;
  const { permission, rolesToPermissions } = role.module;
  return withConsistencyTransaction(db, async () => {
    async function actor(slug: string) {
      const [grant] = await role.find(by("slug", slug));
      if (!grant)
        throw new Error(
          "Seed the " + slug + " role before exercising CRM access",
        );
      const account = await makeAccount(
        subjects,
        randomUUID() + "@example.test",
        grant.id,
      );
      const token = await signJwt(
        { subjectId: account.id, type: "access", lifetimeInSeconds: 900 },
        secret,
      );
      return { ...account, token };
    }
    const first = await actor("user");
    const second = await actor("user");
    const admin = await actor("admin");
    const options = { headers: { Authorization: "Bearer " + admin.token } };
    const store = await ecommerce.store.create({
      data: { slug: randomUUID(), title: { ru: "Мастерская" } },
    });
    const storeId = store.id;
    await subjects.recordAccess.createPublicReadPermission(
      ecommerceModuleStoreRoute,
      storeId,
    );
    const owner = (subjectId: string) => ({
      subjectId,
      ecommerceModuleStoreId: storeId,
      variant: "owner",
    });
    const link = await members.create({ data: owner(first.id) });
    const other = await members.create({ data: owner(second.id) });
    const permissions: string[] = [];
    const wallets: string[] = [];
    const detached = new Set<string>();
    const banks: string[] = [];
    const funnels: string[] = [];

    // Exact paths affect only these disposable subjects and this store.
    async function restrict(method: string, suffix: string, allowed: string) {
      await withConsistencyTransaction(db, async () => {
        const roleId = await subjects.protectedContent.personalRoleId(allowed);
        for (const actor of [first, second]) {
          const path =
            "/api/rbac/subjects/" +
            actor.id +
            "/ecommerce-module/stores/" +
            storeId +
            suffix;
          const rule = await permission.create({
            data: { type: "HTTP", method, path },
          });
          await rolesToPermissions.create({
            data: { permissionId: rule.id, roleId },
          });
          permissions.push(rule.id);
        }
      });
    }
    return {
      first,
      second,
      store,
      async prepareHiring() {
        await withConsistencyTransaction(db, async () => {
          const [usd] = await billing.currency.find(by("slug", "usd"));
          if (!usd) throw new Error("Seed USD before exercising payouts");
          const bank = await ecommerce.store.create({
            data: { slug: randomUUID() },
          });
          const wallet = await billing.wallet.createWithCurrencies([usd.id]);
          const assignments = ecommerce.storesToBillingModuleWallets;
          await assignments.assign({
            storeId: bank.id,
            walletId: wallet.id,
            role: "servicing",
          });
          await assignments.assign({
            storeId,
            walletId: wallet.id,
            currencyId: usd.id,
            role: "revenue",
          });
          banks.push(bank.id);
          wallets.push(wallet.id);
        });
        await restrict("POST", "/employees", first.id);
      },
      async endPayoutService(id: string) {
        const payout = await subjects.workPayment.agentPayoutOptions(
          storeId,
          id,
        );
        if (
          !payout?.selectedWalletId ||
          !payout.bankStoreId ||
          !banks.includes(payout.bankStoreId)
        )
          throw new Error("Expected an automatic payout at the fixture bank");
        const assignments = ecommerce.storesToBillingModuleWallets;
        const [service] = await assignments.current({
          walletId: payout.selectedWalletId,
          storeId: payout.bankStoreId,
          role: "servicing",
        });
        await assignments.endAssignment({ id: service.id });
      },
      restrictPayout: (id: string) =>
        restrict("PATCH", "/employees/" + id + "/work-wallet", second.id),
      hire: () =>
        subjects.storeEmployees.create(first.id, {
          storeId,
          name: "Помощник",
          operationKey: randomUUID(),
        }),
      async revokeDuringPayout(
        id: string,
        target: "owner" | "employee",
        submit: () => Promise<void>,
      ) {
        const membership =
          target === "owner"
            ? other
            : (
                await subjects.storeAccess.grants({ subjectId: id, storeId })
              ).find((row) => row.variant === "crm-agent");
        if (!membership) throw new Error("Missing test store employee");
        if (target === "employee") detached.add(id);
        await subjects.repository.withWalletLocks(["owner:" + id], async () => {
          await submit();
          await waitForWriter();
          await rbacModuleSubjectsToEcommerceModuleStoresApi.delete({
            id: membership.id,
            options,
          });
        });
      },
      restoreEmployee: (id: string) =>
        rbacModuleSubjectsToEcommerceModuleStoresApi.create({
          data: { ...owner(id), variant: "crm-agent" },
          options,
        }),
      revokeHiring: () =>
        rbacModuleSubjectsToEcommerceModuleStoresApi.delete({
          id: link.id,
          options,
        }),
      restoreOwner: (id: string) =>
        rbacModuleSubjectsToEcommerceModuleStoresApi.create({
          data: owner(id),
          options,
        }),
      async prepareFunnel() {
        const funnel = await ecommerce.storesToCrmModuleFunnels.save({
          storeId,
          operationKey: randomUUID(),
          name: "Консультация",
          kind: "consultation",
          definition: {
            initialStageId: "intake",
            stages: [{ id: "intake", name: "Обращение", actions: [] }],
          },
        });
        funnels.push(funnel.id);
        return funnel;
      },
      async demoteDuringEdit(id: string, submit: () => Promise<void>) {
        await withConsistencyTransaction(db, async () => {
          const tx = consistencyContext.getStore()!.database;
          const [row] = await tx
            .select()
            .from(StoreFunnel)
            .where(eq(StoreFunnel.funnelId, id))
            .for("update");
          if (row?.storeId !== storeId)
            throw new Error("Missing test store funnel");
          await submit();
          await waitForWriter();
          await rbacModuleSubjectsToEcommerceModuleStoresApi.update({
            id: link.id,
            data: { variant: "crm-manager" },
            options,
          });
        });
      },
      async cleanup() {
        await withConsistencyTransaction(db, async () => {
          for (const id of permissions)
            await purgeFixtureRecord(permission, id);
          for (const id of funnels) {
            const stages = await crm.funnelsToStages.find(by("funnelId", id));
            for (const stage of stages)
              await purgeFixtureRecord(crm.funnelsToStages, stage.id);
            for (const row of await ecommerce.storesToCrmModuleFunnels
              .records()
              .find(by("funnelId", id))) {
              await purgeFixtureRecord(
                ecommerce.storesToCrmModuleFunnels,
                row.id,
              );
            }
            await purgeFixtureRecord(crm.funnel, id);
            for (const stage of stages)
              await purgeFixtureRecord(crm.stage, stage.stageId);
          }
          const employees = (
            await members.find(by("ecommerceModuleStoreId", storeId))
          ).filter((row) => row.variant === "crm-agent");
          const agentIds = new Set([
            ...detached,
            ...employees.map((row) => row.subjectId),
          ]);
          async function removeWallet(id: string) {
            await cleanWallet(id);
            if (await billing.wallet.findById({ id }))
              throw new Error("Test wallet remains after cleanup");
          }
          for (const subjectId of agentIds) {
            const accounts =
              await subjects.module.subjectsToBillingModuleWallets.find(
                by("subjectId", subjectId),
              );
            for (const account of accounts)
              await removeWallet(account.billingModuleWalletId);
            for (const { socialModuleProfileId } of await profiles.find(
              by("subjectId", subjectId),
            )) {
              for (const { chatId } of await social.profilesToChats.find(
                by("profileId", socialModuleProfileId),
              )) {
                const threads = await social.chatsToThreads.find(
                  by("chatId", chatId),
                );
                for (const { threadId } of threads) {
                  const messages = await social.threadsToMessages.find(
                    by("threadId", threadId),
                  );
                  for (const { messageId } of messages)
                    await purgeFixtureRecord(social.message, messageId);
                }
                await purgeFixtureRecord(social.chat, chatId);
                for (const { threadId } of threads)
                  await purgeFixtureRecord(social.thread, threadId);
              }
              await purgeFixtureRecord(social.profile, socialModuleProfileId);
            }
            await cleanAccount(subjects, { id: subjectId });
          }
          for (const id of wallets) await removeWallet(id);
          for (const id of banks) await purgeFixtureRecord(ecommerce.store, id);
          await subjects.protectedContent.removeRecordPermissions([
            ecommerceModuleStoreRoute + "/" + storeId,
          ]);
          await purgeFixtureRecord(ecommerce.store, storeId);
          for (const account of [first, second, admin]) {
            for (const { socialModuleProfileId } of await profiles.find(
              by("subjectId", account.id),
            )) {
              await purgeFixtureRecord(social.profile, socialModuleProfileId);
            }
            await cleanAccount(subjects, account);
          }
        });
      },
    };
  });
}

/** Seed only the newly registered owner's empty, store-designated test wallet. */
export async function creditWorkWallet(
  host: string,
  ownerId: string,
  slug: string,
  walletId: string,
) {
  if (
    host !== API_SERVICE_URL ||
    !["localhost", "127.0.0.1"].includes(process.env.DATABASE_HOST ?? "")
  ) {
    throw new Error(
      "Work payment fixtures require the local test API and development database",
    );
  }
  const subject = configureSubjectRecordAccess(createAppAssembly());
  await withConsistencyTransaction(getDrizzle({}), async () => {
    const { billing, ecommerce } = subject.modules;
    const [usd] = await billing.currency.find(by("slug", "usd"));
    const [store] = await ecommerce.store.find(by("slug", slug));
    const links = await subject.module.subjectsToEcommerceModuleStores.find(
      by("ecommerceModuleStoreId", store.id),
    );
    const assignment = await ecommerce.storesToBillingModuleWallets.settlement(
      store.id,
      "work-funding",
      usd.id,
    );
    if (
      !/^Статьи [a-f0-9]{8}$/.test(store.title?.ru ?? "") ||
      !links.some(
        (link) => link.subjectId === ownerId && link.variant === "owner",
      ) ||
      assignment?.walletId !== walletId ||
      usd.minorUnitDigits !== 8 ||
      Number(await billing.walletsToCurrencies.total(walletId, usd.id)) !== 0
    ) {
      throw new Error("Expected an empty USD wallet for this test store");
    }
    // Each model round reserves its maximum cost on top of earlier settled calls.
    await billing.walletsToCurrencies.applyDelta(walletId, usd.id, "5");
  });
}
