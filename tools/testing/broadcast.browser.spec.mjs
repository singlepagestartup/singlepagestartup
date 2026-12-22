/**
 * BDD Scenario: a subscriber receives a new channel message.
 * Given: a project displays one message and the subscription count.
 * When: a WebSocket notification starts a slow refresh and the connection resumes.
 * Then: the first message stays readable. New messages, including one sent
 * while disconnected, appear exactly once. The connection indicator appears
 * on disconnect and disappears after recovery.
 *
 * Chromium runs the Host's revalidation listener and the public Broadcast reader.
 * Playwright supplies the page, HTTP responses and remote WebSocket frames.
 */
import { expect, test } from "bun:test";
import { build } from "esbuild";
import { randomUUID } from "node:crypto";
import { launchBrowser } from "./browser-chromium.mjs";

const origin = "https://broadcast.example.test";
const socketOrigin = "wss://broadcast.example.test";
const collection = "/api/broadcast/channels-to-messages";

async function consumer() {
  const result = await build({
    entryPoints: ["tools/testing/broadcast-feed.tsx"],
    tsconfig: "tsconfig.base.json",
    platform: "browser",
    bundle: true,
    write: false,
    // Use the hook's ESM entry and the package's empty browser marker.
    // Any accidental use of Next's server cache in the browser must fail.
    alias: {
      "react-use-websocket": "react-use-websocket/src/index.ts",
      "server-only": "client-only",
      "next/cache": "server-only",
    },
    banner: { js: "var process = { env: {} };" },
    define: {
      __dirname: '"/"',
      "process.env.NODE_ENV": '"production"',
      "process.env": JSON.stringify({
        NEXT_PUBLIC_API_SERVICE_URL: origin,
        NEXT_PUBLIC_API_SERVICE_WS_URL: socketOrigin,
      }),
    },
  });
  return result.outputFiles[0].text;
}

function entry(channelId, payload, orderIndex) {
  const message = { id: randomUUID(), variant: "default", payload };
  const relation = {
    id: randomUUID(),
    variant: "default",
    channelId,
    messageId: message.id,
    orderIndex,
  };
  return { relation, message };
}

async function subscription(pending) {
  let timer;
  try {
    return await Promise.race([
      pending,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("No channel subscription")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function serve(page, pendingResponse) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (event) => {
    if (event.type() === "error") errors.push(event.text());
  });
  const channelId = randomUUID();
  const url = origin + "/" + channelId;
  const records = [];
  const ref = randomUUID();
  const epoch = randomUUID();
  let nextConnection = Promise.withResolvers();

  function send(socket, type) {
    socket.send(
      JSON.stringify({
        protocol: 1,
        type,
        epoch,
        cursor: String(records.length),
        refs: [ref],
      }),
    );
  }
  await page.routeWebSocket("**/*", (socket) => {
    const current = nextConnection;
    if (socket.url() !== socketOrigin + "/ws/revalidation") {
      errors.push("Unexpected socket");
      return socket.close();
    }
    socket.onMessage((raw) => {
      const { type, refs } = JSON.parse(String(raw));
      if (type !== "subscribe" || !refs.includes(ref)) return;
      send(socket, "ready");
      current.resolve(socket);
    });
  });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const { origin: host, pathname, searchParams } = new URL(request.url());
    if (request.url() === url && request.isNavigationRequest()) {
      return route.fulfill({
        contentType: "text/html",
        body: '<div id="app"></div>',
      });
    }
    if (request.method() === "GET" && host === origin) {
      if (
        pathname === collection &&
        searchParams.get("filters[and][0][column]") === "channelId" &&
        searchParams.get("filters[and][0][method]") === "eq" &&
        searchParams.get("filters[and][0][value]") === channelId
      ) {
        if (records.length === 2) await pendingResponse;
        const metadata = {
          protocol: 1,
          epoch,
          cursor: String(records.length),
          ref,
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        };
        return route.fulfill({
          headers: {
            "X-SPS-Consistency": Buffer.from(JSON.stringify(metadata)).toString(
              "base64url",
            ),
          },
          json: { data: records.map((item) => item.relation) },
        });
      }
      const item = records.find(
        ({ relation }) =>
          pathname === collection + "/" + relation.id + "/message",
      );
      if (item) return route.fulfill({ json: { data: item } });
    }
    errors.push(request.method() + " " + pathname);
    return route.abort();
  });
  return {
    url,
    errors,
    publish(payload) {
      records.push(entry(channelId, payload, records.length));
    },
    async notify(type) {
      send(await subscription(nextConnection.promise), type);
    },
    async disconnect() {
      const socket = await subscription(nextConnection.promise);
      nextConnection = Promise.withResolvers();
      await socket.close({ code: 1001 });
    },
  };
}

async function expectFeed(page, expected) {
  const messages = page
    .getByRole("list", { name: "Updates" })
    .getByRole("listitem");
  const count = page.getByLabel("Message count");
  expect(await messages.allTextContents()).toEqual(expected);
  expect(await count.innerText()).toBe(String(expected.length));
  for (const message of expected) {
    expect(await messages.getByText(message, { exact: true }).isVisible()).toBe(
      true,
    );
  }
}

test("broadcast.feed · a slow update and reconnect preserve each message once", async () => {
  const script = await consumer();
  const browser = await launchBrowser();
  const release = Promise.withResolvers();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const channel = await serve(page, release.promise);
    const first = "The doors open at nine";
    const second = "Meet at the main entrance";
    const missed = "The workshop moved to room seven";
    channel.publish(first);
    await page.goto(channel.url);
    await page.addScriptTag({ content: script });
    await page.getByText(first, { exact: true }).waitFor();
    await expectFeed(page, [first]);

    channel.publish(second);
    const reading = page.waitForRequest(origin + collection + "?*");
    await channel.notify("invalidate");
    await reading;
    // Keep the response pending for a paint so the loading state is observable.
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await expectFeed(page, [first]);
    release.resolve();
    await page.getByText(second, { exact: true }).waitFor();
    await expectFeed(page, [first, second]);

    const indicator = page.getByRole("button", { name: "Connection status" });
    expect(await indicator.count()).toBe(0);
    await channel.disconnect();
    channel.publish(missed);
    await indicator.focus();
    const tooltip = page.getByRole("tooltip");
    await tooltip.filter({ hasText: "Reconnecting to live updates" }).waitFor();
    await channel.notify("resync");
    await tooltip.filter({ hasText: "Real-time updates are active" }).waitFor();
    await page.getByText(missed, { exact: true }).waitFor();
    await expectFeed(page, [first, second, missed]);
    await indicator.waitFor({ state: "hidden" });
    expect(await tooltip.count()).toBe(0);
    expect(channel.errors).toEqual([]);
  } finally {
    release.resolve();
    await browser.close();
  }
}, 30000);
