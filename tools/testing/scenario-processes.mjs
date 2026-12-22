import { spawn } from "node:child_process";
import { constants } from "node:os";
import { setTimeout as delay } from "node:timers/promises";

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if (error.code === "ESRCH") return false;
    // Darwin can return EPERM while reaping the last group member. Keep
    // checking until ESRCH confirms exit or the cleanup deadline fails.
    if (error.code === "EPERM") return true;
    throw error;
  }
}

async function stopGroups(groups) {
  for (const [signal, grace] of [
    ["SIGTERM", 5000],
    ["SIGKILL", 2000],
  ]) {
    const deadline = Date.now() + grace;
    for (const pid of groups) signalGroup(pid, signal);
    while (groups.size) {
      for (const pid of groups) {
        if (!signalGroup(pid, 0)) groups.delete(pid);
      }
      if (!groups.size) return;
      if (Date.now() >= deadline) break;
      await delay(25);
    }
  }
  if (groups.size)
    throw new Error(
      "Could not stop scenario process groups " + [...groups].join(", "),
    );
}

export class ScenarioProcesses {
  #groups = new Set();
  #stopping;

  start(command, args, options) {
    const child = spawn(command, args, {
      stdio: "inherit",
      ...options,
      detached: true,
    });
    if (child.pid) this.#groups.add(child.pid);
    const done = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => {
        // A child may leave workers behind when its own process exits.
        if (child.pid && !signalGroup(child.pid, 0))
          this.#groups.delete(child.pid);
        resolve(code ?? 128 + constants.signals[signal]);
      });
    });
    return { child, done };
  }

  stop() {
    this.#stopping ??= stopGroups(this.#groups);
    return this.#stopping;
  }
}
