/**
 * Given a wallet challenge persisted in the configured database.
 * When two requests submit the same signed text, or the owner or chain changes.
 * Then the original challenge can be accepted only once for the intended owner.
 */
import { randomUUID } from "node:crypto";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createAppAssembly } from "@sps/shared-backend-api";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/action/backend/app/api/src/lib/bootstrap";
import { Challenge } from "./challenge";

const action = createService(createAppAssembly());
const owner = randomUUID();
const subject = {
  module: { action },
  isAuthorizedService: { getSubjectId: async () => owner },
};
const challenge = new Challenge(subject as any);
const wallet = privateKeyToAccount(generatePrivateKey());
const address = wallet.address;
const written: string[] = [];

beforeAll(() => {
  // Action.create also sweeps unrelated expired rows. Keep this test isolated.
  jest.spyOn(action.repository, "find").mockResolvedValue([]);
});

afterAll(async () => {
  jest.restoreAllMocks();
  try {
    for (const id of written) {
      await action.delete({ id });
      expect(await action.findById({ id })).toBeFalsy();
    }
  } finally {
    await getPostgresClient().end();
    resetPostgresClient();
  }
});

async function issue(purpose: "authentication" | "link") {
  const { message, nonce } = await challenge.issue({
    data: { address, chainId: 10, purpose },
    authorization: "session",
  });
  const id = nonce.replace(
    /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
    "$1-$2-$3-$4-$5",
  );
  written.push(id);
  const signature = await wallet.signMessage({ message });
  return { id, signed: { message, address, signature } };
}

it("admits exactly one simultaneous sign-in and refuses replay", async () => {
  const { signed } = await issue("authentication");
  const results = await Promise.allSettled([
    challenge.verify(signed),
    challenge.verify(signed),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  await expect(challenge.verify(signed)).rejects.toThrow("used or expired");
});

it("leaves a link usable by its owner after another subject or chain is rejected", async () => {
  const { signed } = await issue("link");
  await expect(challenge.verify(signed, randomUUID())).rejects.toThrow(
    "Invalid",
  );
  const message = signed.message.replace("Chain ID: 10", "Chain ID: 11");
  const signature = await wallet.signMessage({ message });
  await expect(
    challenge.verify({ address, message, signature }, owner),
  ).rejects.toThrow("Invalid");
  await expect(challenge.verify(signed, owner)).resolves.toBeUndefined();
});

it.each([{ expiresAt: new Date(0) }, { payload: { type: "oauth-state" } }])(
  "refuses a stale or unrelated Action without consuming it",
  async (data) => {
    const { signed, id } = await issue("authentication");
    const stored = await action.findById({ id });
    const patch = data.payload
      ? { payload: { ...stored?.payload, ...data.payload } }
      : data;
    await action.update({ id, data: patch });
    await expect(challenge.verify(signed)).rejects.toThrow("Invalid");
    const updated = await action.findById({ id });
    expect(updated?.consumedAt).toBeNull();
  },
);
