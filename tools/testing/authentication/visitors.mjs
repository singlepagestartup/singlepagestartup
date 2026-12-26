import { afterAll, afterEach, beforeAll } from "bun:test";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { cleanVisitors } from "./cleanup";
import { credentials, visitor } from "./session.mjs";

export function browserVisitors({ consultations = false } = {}) {
  let servers, browser;
  const run = {
    consultations,
    started: new Date(),
    guests: new Set(),
    emails: new Set(),
    registrationIds: new Set(),
  };

  beforeAll(async () => {
    servers = await startBrowserServers();
    servers.trackRegistration = (email, challengeId) => {
      if (run.emails.has(email)) run.registrationIds.add(challengeId);
    };
    browser = await launchBrowser();
  }, 300000);

  afterEach(async () => {
    for (const context of browser?.contexts() ?? []) await context.close();
  }, 30000);

  afterAll(async () => {
    try {
      await browser?.close();
    } finally {
      try {
        if (run.guests.size || run.registrationIds.size)
          await cleanVisitors(run);
      } finally {
        await servers?.stop();
      }
    }
  }, 120000);

  return {
    arrive: () => visitor(browser, servers, run),
    trackGuest: (id) => run.guests.add(id),
    // A provider charge must keep its customer, task and settlement history.
    retainPaidConversation: (id) => run.guests.delete(id),
    account: () => credentials(run),
    get servers() {
      return servers;
    },
  };
}
