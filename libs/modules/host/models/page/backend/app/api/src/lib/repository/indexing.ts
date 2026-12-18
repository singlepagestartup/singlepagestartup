import { Provider } from "@sps/providers-kv";
import { INDEXNOW_BATCH_SIZE, KV_PROVIDER } from "@sps/shared-utils";

/** Temporary handoff from the seed process to the API replicas of this release. */
export class IndexingRepository {
  private readonly kv = new Provider({ type: KV_PROVIDER });

  constructor(private readonly scope: string) {}

  private async run(script: string, args: string[] = []) {
    await this.kv.connect();
    return this.kv.eval({
      prefix: "host:page:indexnow:seed",
      key: this.scope,
      script,
      args,
    });
  }

  async add(urls: string[]) {
    for (let offset = 0; offset < urls.length; offset += 500) {
      await this.run(
        "redis.call('SADD', KEYS[1], unpack(ARGV)); return redis.call('EXPIRE', KEYS[1], 1800)",
        urls.slice(offset, offset + 500),
      );
    }
  }

  async pending() {
    return Number(await this.run("return redis.call('SCARD', KEYS[1])")) > 0;
  }

  async take(): Promise<string[]> {
    // Atomically assign a URL to one replica. Never replay an ambiguous POST.
    const result = await this.run(
      "return redis.call('SPOP', KEYS[1], ARGV[1])",
      [String(INDEXNOW_BATCH_SIZE)],
    );
    if (
      !Array.isArray(result) ||
      !result.every((url) => typeof url === "string")
    )
      throw new Error("Invalid IndexNow queue response");
    return result;
  }
}
