import { createHash } from "node:crypto";
import {
  NEXT_PUBLIC_HOST_SERVICE_URL,
  RBAC_EVM_LEGACY_TIMESTAMP_MESSAGE,
  RBAC_EVM_MAX_CLOCK_SKEW_IN_SECONDS,
  RBAC_EVM_NONCE_LIFETIME_IN_SECONDS,
  RBAC_EVM_RPC_TIMEOUT_IN_MILLISECONDS,
  RBAC_EVM_RPC_URL,
} from "@sps/shared-utils";
import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  isHex,
  verifyMessage,
  type Address,
  type Hex,
} from "viem";
import { mainnet } from "viem/chains";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";
import type { SubjectServiceDependencies } from "../../index";

export interface IChallengeProps {
  authorization?: string;
  data: {
    address: Address;
    purpose?: "authentication" | "link";
    chainId?: number;
  };
}

export interface ISignedMessage {
  address: Address;
  message: string;
  signature: Hex;
}

interface IChallenge {
  address: Address;
  chainId: number;
  issuedAt: Date;
  expirationTime: Date;
  subjectId?: string;
}

const actionType = "evm-nonce";

export class Challenge {
  constructor(
    readonly service: SubjectServiceDependencies<"isAuthorizedService">,
  ) {}

  protected get origin() {
    return new URL(NEXT_PUBLIC_HOST_SERVICE_URL);
  }

  protected get allowLegacyTimestamp() {
    return RBAC_EVM_LEGACY_TIMESTAMP_MESSAGE;
  }

  // The database assigns the Action id. The nonce is this id without dashes.
  // Keep the remaining signed fields and the link owner bound to the same row.
  protected fields({
    address,
    chainId,
    issuedAt,
    expirationTime,
    subjectId,
  }: IChallenge) {
    const { host: domain, origin } = this.origin;
    const statement = subjectId
      ? `Link this wallet to your ${domain} account.`
      : `Sign in to ${domain} with your wallet.`;
    const fields = {
      address: getAddress(address),
      domain,
      uri: origin,
      version: "1" as const,
      statement,
      chainId,
      issuedAt,
      expirationTime,
    };
    const proof = createHash("sha256")
      .update(JSON.stringify([fields, subjectId]))
      .digest("hex");
    return { fields, proof };
  }

  async issue({ data, authorization }: IChallengeProps) {
    const { address, purpose = "authentication", chainId = 1 } = data ?? {};
    if (
      typeof address !== "string" ||
      !isAddress(address, { strict: false }) ||
      !Number.isSafeInteger(chainId) ||
      chainId < 1
    ) {
      throw new Error("Validation error. Invalid address or chain");
    }
    if (purpose !== "authentication" && purpose !== "link") {
      throw new Error("Validation error. Invalid purpose");
    }

    let subjectId: string | undefined;
    if (purpose === "link") {
      if (!authorization) {
        throw new Error(
          "Authentication error. A link requires an active session",
        );
      }
      subjectId = await this.service.isAuthorizedService.getSubjectId(
        authorization,
        true,
      );
    }
    const issuedAt = new Date();
    const expirationTime = new Date(
      issuedAt.getTime() + RBAC_EVM_NONCE_LIFETIME_IN_SECONDS * 1000,
    );
    const { fields, proof } = this.fields({
      address,
      chainId,
      issuedAt,
      expirationTime,
      subjectId,
    });
    const action = await this.service.module.action.create({
      data: { expiresAt: expirationTime, payload: { type: actionType, proof } },
    });
    const nonce = action.id.replaceAll("-", "");
    return {
      nonce,
      message: createSiweMessage({ ...fields, nonce }),
      issuedAt: issuedAt.toISOString(),
      expiresAt: expirationTime.toISOString(),
    };
  }

  async verify(data: ISignedMessage, subjectId?: string) {
    const { address, message, signature } = data ?? {};
    if (
      typeof address !== "string" ||
      !isAddress(address, { strict: false }) ||
      typeof message !== "string" ||
      !isHex(signature) ||
      signature.length <= 2
    ) {
      throw new Error("Validation error. Invalid signature or message");
    }

    if (this.allowLegacyTimestamp && /^\d+$/.test(message)) {
      this.checkTime(Number(message), 300);
      await this.assertSignature(data, mainnet.id);
      return;
    }

    const { nonce, chainId, issuedAt, expirationTime } =
      parseSiweMessage(message);
    if (
      !nonce ||
      !/^[0-9a-f]{32}$/.test(nonce) ||
      !chainId ||
      !Number.isSafeInteger(chainId) ||
      !issuedAt ||
      !expirationTime ||
      !(expirationTime.getTime() > Date.now())
    ) {
      throw new Error("Validation error. Invalid or expired wallet challenge");
    }
    this.checkTime(issuedAt.getTime(), RBAC_EVM_NONCE_LIFETIME_IN_SECONDS);
    const { fields, proof } = this.fields({
      address,
      chainId,
      issuedAt,
      expirationTime,
      subjectId,
    });
    if (createSiweMessage({ ...fields, nonce }) !== message) {
      throw new Error("Validation error. Invalid wallet challenge");
    }
    await this.assertSignature(data, chainId);

    const consumedAt = new Date();
    const claimed = await this.service.module.action.consume({
      id: nonce.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5"),
      data: { consumedAt },
      filters: {
        and: [
          { column: "payload->>type", method: "eq", value: actionType },
          { column: "payload->>proof", method: "eq", value: proof },
          { column: "consumedAt", method: "isNull", value: undefined },
          {
            column: "expiresAt",
            method: "gt",
            value: consumedAt.toISOString(),
          },
        ],
      },
    });
    if (!claimed) {
      throw new Error(
        "Authentication error. Invalid, used or expired wallet challenge",
      );
    }
  }

  private checkTime(timestamp: number, lifetime: number) {
    const age = Date.now() - timestamp;
    if (
      !Number.isFinite(age) ||
      age < -RBAC_EVM_MAX_CLOCK_SKEW_IN_SECONDS * 1000 ||
      age >= lifetime * 1000
    ) {
      throw new Error("Validation error. Invalid date in message");
    }
  }

  protected async assertSignature(
    { address, signature, message }: ISignedMessage,
    chainId: number,
  ) {
    const signed = { address, signature, message };
    // A standard wallet can be verified locally. Contract signatures need a
    // node on the same chain, never a fallback to an unrelated network.
    if (await verifyMessage(signed).catch(() => false)) {
      return;
    }
    if (chainId === mainnet.id) {
      const client = createPublicClient({
        chain: mainnet,
        transport: http(RBAC_EVM_RPC_URL || undefined, {
          timeout: RBAC_EVM_RPC_TIMEOUT_IN_MILLISECONDS,
          retryCount: 0,
        }),
      });
      if (await client.verifyMessage(signed)) {
        return;
      }
    }
    throw new Error("Validation error. Invalid signature");
  }
}
