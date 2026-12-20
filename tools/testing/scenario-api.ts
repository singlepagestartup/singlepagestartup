// server.ts finishes loading only after Bun has successfully bound the port.
import { writeFileSync } from "node:fs";
import "../../apps/api/server";

writeFileSync(process.argv[2], String(process.pid), {
  flag: "wx",
  mode: 0o600,
});
