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

  async addChanges(changes: string[]) {
    for (let offset = 0; offset < changes.length; offset += 500) {
      await this.run(
        "local k=KEYS[1]..':changes'; redis.call('SADD', k, unpack(ARGV)); return redis.call('EXPIRE', k, 1800)",
        changes.slice(offset, offset + 500),
      );
    }
  }

  async pending() {
    return (
      Number(
        await this.run(
          "return redis.call('EXISTS', KEYS[1], KEYS[1]..':changes')",
        ),
      ) > 0
    );
  }

  async takeChanges() {
    return this.strings(
      await this.run(
        "local k=KEYS[1]..':changes'; local rows=redis.call('SMEMBERS', k); redis.call('DEL', k); return rows",
      ),
    );
  }

  async take(): Promise<string[]> {
    // Atomically assign a URL to one replica. Never replay an ambiguous POST.
    const result = await this.run(
      "return redis.call('SPOP', KEYS[1], ARGV[1])",
      [String(INDEXNOW_BATCH_SIZE)],
    );
    return this.strings(result);
  }

  private strings(result: unknown): string[] {
    if (
      !Array.isArray(result) ||
      !result.every((url) => typeof url === "string")
    )
      throw new Error("Invalid IndexNow queue response");
    return result;
  }
}
