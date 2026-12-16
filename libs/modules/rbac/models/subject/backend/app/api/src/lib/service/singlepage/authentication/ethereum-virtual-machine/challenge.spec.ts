/**
 * Given a wallet and the configured Host.
 * When a visitor asks to log in or attach the wallet.
 * Then only the issued message can be redeemed for the intended purpose.
 */
import { randomUUID } from "node:crypto";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { parseSiweMessage } from "viem/siwe";
import { Challenge } from "./challenge";

jest.mock("@sps/shared-utils", () => ({
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://shop.example",
  RBAC_EVM_LEGACY_TIMESTAMP_MESSAGE: false,
  RBAC_EVM_NONCE_LIFETIME_IN_SECONDS: 120,
  RBAC_EVM_MAX_CLOCK_SKEW_IN_SECONDS: 0,
}));

const wallet = privateKeyToAccount(generatePrivateKey());
const address = wallet.address;
const chainId = 10;

function setup() {
  const consume = jest.fn().mockResolvedValue({ id: randomUUID() });
  const create = jest.fn().mockResolvedValue({ id: randomUUID() });
  const getSubjectId = jest.fn().mockResolvedValue("owner");
  const subject = {
    module: { action: { create, consume } },
    isAuthorizedService: { getSubjectId },
  };
  const challenge = new Challenge(subject as any);
  return { challenge, create, consume, getSubjectId };
}

async function sign(message: string) {
  const signature = await wallet.signMessage({ message });
  return { message, signature, address };
}

it("issues a bounded message for the configured site and selected wallet", async () => {
  const { challenge } = setup();
  const issued = await challenge.issue({ data: { address, chainId } });
  expect(parseSiweMessage(issued.message)).toMatchObject({
    domain: "shop.example",
    uri: "https://shop.example",
    address,
    chainId,
    version: "1",
    nonce: issued.nonce,
    issuedAt: new Date(issued.issuedAt),
    expirationTime: new Date(issued.expiresAt),
  });
  const signed = await sign(issued.message);
  await expect(challenge.verify(signed)).resolves.toBeUndefined();
});

it("requires a live session to issue a linking challenge", async () => {
  const { challenge, getSubjectId, create } = setup();
  const data = { address, purpose: "link" as const };
  await expect(challenge.issue({ data })).rejects.toThrow("active session");
  getSubjectId.mockRejectedValueOnce(new Error("Revoked session"));
  await expect(
    challenge.issue({ data, authorization: "revoked" }),
  ).rejects.toThrow("Revoked");
  expect(create).not.toHaveBeenCalled();
});

it("rejects a signature from a different wallet without spending the challenge", async () => {
  const { challenge, consume } = setup();
  const { message } = await challenge.issue({ data: { address, chainId } });
  const signature = await privateKeyToAccount(generatePrivateKey()).signMessage(
    { message },
  );
  await expect(
    challenge.verify({ message, address, signature }),
  ).rejects.toThrow("signature");
  expect(consume).not.toHaveBeenCalled();
});

it("rejects a different site, purpose and expired message before claiming the action", async () => {
  const { challenge, consume } = setup();
  const { message, expiresAt } = await challenge.issue({
    data: { address, chainId },
  });
  const changedSite = await sign(
    message.replaceAll("shop.example", "other.example"),
  );
  await expect(challenge.verify(changedSite)).rejects.toThrow("challenge");
  const signed = await sign(message);
  await expect(challenge.verify(signed, "owner")).rejects.toThrow("challenge");
  const now = jest.spyOn(Date, "now").mockReturnValue(Date.parse(expiresAt));
  try {
    await expect(challenge.verify(signed)).rejects.toThrow("expired");
  } finally {
    now.mockRestore();
  }
  expect(consume).not.toHaveBeenCalled();
});

it("accepts a legacy timestamp only by explicit opt-in and within both time bounds", async () => {
  const { challenge } = setup();
  class Legacy extends Challenge {
    protected override get allowLegacyTimestamp() {
      return true;
    }
  }
  const legacy = new Legacy(challenge.service);
  const recent = await sign(String(Date.now()));
  await expect(challenge.verify(recent)).rejects.toThrow();
  await expect(legacy.verify(recent)).resolves.toBeUndefined();
  for (const text of [
    String(Date.now() - 301000),
    String(Date.now() + 60000),
    recent.message + " trailing text",
  ]) {
    const signed = await sign(text);
    await expect(legacy.verify(signed)).rejects.toThrow();
  }
});
