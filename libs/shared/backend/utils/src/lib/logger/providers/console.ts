import { ILogger } from "../interface";
import { runtimeErrorRecord } from "../error-record";
import { versionedDiagnostic } from "../error-record/projection";

export class ConsoleLogger implements ILogger {
  errorEvent(record: Record<string, unknown>) {
    console.error(JSON.stringify(versionedDiagnostic(record)));
  }

  info(...args: any[]) {
    console.log("[INFO]", ...args);
  }

  warn(...args: any[]) {
    console.warn("[WARN]", ...args);
  }

  error(...args: any[]) {
    this.errorEvent(runtimeErrorRecord(args));
  }

  debug(...args: any[]) {
    if (process.env.NODE_ENV === "development") {
      console.debug("[DEBUG]", ...args);
    }
  }
}
