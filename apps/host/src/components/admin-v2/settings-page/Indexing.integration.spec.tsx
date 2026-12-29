/**
 * @jest-environment jsdom
 *
 * BDD Suite: administrator search indexing (#507).
 * Given an authenticated administrator with a verified site and pending pages.
 * When the administrator checks the site, scans for changes, selects pages,
 * and submits them from Settings.
 * Then only the selected URLs are submitted. During a scan or cooldown the
 * submission is disabled. A failure remains visible, and the administrator
 * can recover using fresh status without losing the submission response.
 * HTTP and the clock are controlled. Settings, Page SDK and cache are real.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type {
  IIndexingCheck,
  IIndexingPagesInput,
  IIndexingSubmitInput,
  IIndexingScan,
  IIndexingSubmission,
} from "@sps/host/models/page/sdk/model";

const publicOrigin = "https://api.site.test";
const originalPublicOrigin = process.env.NEXT_PUBLIC_API_SERVICE_URL;
const originalInternalOrigin = process.env.API_SERVICE_URL;
let SettingsPageComponent: typeof import("./index").SettingsPageComponent;
let queryClient: typeof import("@sps/host/models/page/sdk/client").queryClient;
type IIndexingRequest =
  | { action: "scan" | "check" }
  | ({ action: "pages" } & IIndexingPagesInput)
  | ({ action: "submit" } & IIndexingSubmitInput);
let schemas: typeof import("@sps/host/models/page/sdk/model");

const pendingUrl = "https://site.test/en/blog/new";
const otherPendingUrl = "https://site.test/ru/blog/new";
const catalogueUrl = "https://site.test/en/catalog";
const token = "fixture-indexing-administrator";
const requests: IIndexingRequest[] = [];
const unexpected: string[] = [];

function state(scan: Partial<IIndexingScan> = {}): IIndexingCheck {
  return {
    origin: "https://site.test",
    key: "verified",
    dns: { google: "found", bing: "found", yandex: "found" },
    scan: {
      automatic: true,
      baseline: false,
      status: "complete",
      total: 40,
      read: 39,
      created: 1,
      changed: 2,
      skipped: 1,
      submitted: 0,
      pending: 2,
      pendingUrls: [pendingUrl, otherPendingUrl],
      ...scan,
    },
  };
}

function serve(initial: IIndexingCheck) {
  const fixture = {
    current: initial,
    check: (): IIndexingCheck | Promise<IIndexingCheck> => fixture.current,
    scan: (): IIndexingScan => {
      fixture.current = {
        ...fixture.current,
        scan: { ...fixture.current.scan, status: "running", error: undefined },
      };
      return fixture.current.scan;
    },
    submit: (urls: string[]): IIndexingSubmission => {
      const remaining = fixture.current.scan.pendingUrls.filter(
        (url) => !urls.includes(url),
      );
      fixture.current = {
        ...fixture.current,
        scan: {
          ...fixture.current.scan,
          submitted: fixture.current.scan.submitted + urls.length,
          pendingUrls: remaining,
          pending: remaining.length,
        },
      };
      return { key: "verified", status: 202, submitted: urls, skipped: [] };
    },
  };

  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = String(input);
    if (
      !url.startsWith(`${publicOrigin}/api/host/pages/indexing/`) ||
      options?.method !== "POST" ||
      new Headers(options.headers).get("authorization") !== `Bearer ${token}`
    ) {
      unexpected.push(`${options?.method} ${url}`);
      return new Response(null, { status: 403 });
    }

    let request: IIndexingRequest;
    try {
      const action = url.slice(
        (publicOrigin + "/api/host/pages/indexing/").length,
      );
      const input = JSON.parse(String(options.body));
      switch (action) {
        case "scan":
          request = { action, ...schemas.indexingScanSchema.parse(input) };
          break;
        case "check":
          request = { action, ...schemas.indexingCheckSchema.parse(input) };
          break;
        case "pages":
          request = { action, ...schemas.indexingPagesSchema.parse(input) };
          break;
        case "submit":
          request = { action, ...schemas.indexingSubmitSchema.parse(input) };
          break;
        default:
          throw new Error("Unexpected route");
      }
    } catch {
      unexpected.push(String(options.body));
      return new Response(null, { status: 400 });
    }

    const respond = (data: unknown) =>
      new Response(JSON.stringify({ data }), {
        headers: { "content-type": "application/json" },
      });

    requests.push(request);
    switch (request.action) {
      case "check":
        return respond(await fixture.check());
      case "scan":
        return respond(fixture.scan());
      case "submit":
        return respond(fixture.submit(request.urls));
      case "pages":
        if (request.query === "" && request.offset === 0) {
          return respond({ urls: [catalogueUrl], total: 1 });
        }
    }
    unexpected.push(JSON.stringify(request));
    return new Response(null, { status: 400 });
  });
  return fixture;
}

function actions(name: IIndexingRequest["action"]) {
  return requests.filter(({ action }) => action === name);
}

function settings() {
  return within(screen.getByTestId("indexing-settings"));
}

function button(name: string) {
  return settings().getByRole("button", { name }) as HTMLButtonElement;
}

async function openSettings(language = "en") {
  const view = render(<SettingsPageComponent language={language} />);
  fireEvent.click(button(language === "ru" ? "Проверить сайт" : "Check site"));
  await settings().findByRole("checkbox", { name: pendingUrl });
  await settings().findByRole("checkbox", { name: catalogueUrl });
  return view;
}

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

beforeAll(async () => {
  process.env.NEXT_PUBLIC_API_SERVICE_URL = publicOrigin;
  process.env.API_SERVICE_URL = "http://api.internal.test";
  // The actual SDK reads these origins when it is imported.
  ({ queryClient } = await import("@sps/host/models/page/sdk/client"));
  schemas = await import("@sps/host/models/page/sdk/model");
  ({ SettingsPageComponent } = await import("./index"));
});

afterAll(() => {
  if (originalPublicOrigin === undefined)
    delete process.env.NEXT_PUBLIC_API_SERVICE_URL;
  else process.env.NEXT_PUBLIC_API_SERVICE_URL = originalPublicOrigin;
  if (originalInternalOrigin === undefined) delete process.env.API_SERVICE_URL;
  else process.env.API_SERVICE_URL = originalInternalOrigin;
});

beforeEach(() => {
  requests.length = 0;
  unexpected.length = 0;
  document.cookie = `rbac.subject.jwt=${token}; path=/`;
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  document.cookie = "rbac.subject.jwt=; max-age=0; path=/";
  jest.restoreAllMocks();
  jest.useRealTimers();
  expect(unexpected).toEqual([]);
});

it("submits only the selected pending URL without launching a scan", async () => {
  serve(state());
  await openSettings();
  expect(settings().getByText("Daily at 04:00 MSK")).toBeTruthy();
  expect(settings().getByText("39 / 40")).toBeTruthy();
  expect(settings().getByText("Pending submission")).toBeTruthy();

  fireEvent.click(settings().getByRole("checkbox", { name: pendingUrl }));
  fireEvent.click(button("Send to IndexNow (1)"));

  expect(
    await settings().findByText(/HTTP 202.*checking the key/),
  ).toBeTruthy();
  expect(
    await settings().findByRole("button", { name: "Send to IndexNow (0)" }),
  ).toBeTruthy();
  await waitFor(() =>
    expect(settings().queryByRole("checkbox", { name: pendingUrl })).toBeNull(),
  );
  expect(
    settings().getByRole("checkbox", { name: otherPendingUrl }),
  ).toBeTruthy();
  expect(settings().getByRole("checkbox", { name: catalogueUrl })).toBeTruthy();
  expect(button("Send to IndexNow (0)").disabled).toBe(true);
  expect(actions("submit")).toEqual([{ action: "submit", urls: [pendingUrl] }]);
  expect(actions("scan")).toEqual([]);
});

it("runs a manual scan, blocks submission while running, and stops monitoring when complete or closed", async () => {
  jest.useFakeTimers();
  const fixture = serve(state({ status: "idle", baseline: true }));
  const { unmount } = await openSettings();
  expect(
    settings().getByText(
      "The first scan saves the baseline without submitting all pages.",
    ),
  ).toBeTruthy();
  fireEvent.click(button("Check changes now"));
  await settings().findByText("Checking pages");
  expect(button("Check changes now").disabled).toBe(true);
  fireEvent.click(settings().getByRole("checkbox", { name: pendingUrl }));
  expect(button("Send to IndexNow (1)").disabled).toBe(true);

  const checksBeforePolling = actions("check").length;
  await advance(5000);
  expect(actions("check").length).toBeGreaterThan(checksBeforePolling);
  fixture.current = state();
  await advance(5000);
  await settings().findByText("Scan complete");
  expect(button("Send to IndexNow (1)").disabled).toBe(false);
  const checksAfterCompletion = actions("check").length;
  await advance(15000);
  expect(actions("check")).toHaveLength(checksAfterCompletion);

  fireEvent.click(button("Check changes now"));
  await settings().findByText("Checking pages");
  unmount();
  const checksOnClose = actions("check").length;
  await advance(15000);
  expect(actions("check")).toHaveLength(checksOnClose);
  expect(actions("submit")).toEqual([]);
});

it("shows the interrupted scan and recovers through the Russian retry action", async () => {
  jest.useFakeTimers();
  const fixture = serve(state({ status: "failed", error: "interrupted" }));
  await openSettings("ru");
  expect(settings().getByRole("alert").textContent).toBe(
    "Проверка прервана. Запустите её ещё раз.",
  );
  fireEvent.click(button("Повторить проверку изменений"));
  await settings().findByText("Проверка идёт");
  expect(settings().queryByRole("alert")).toBeNull();
  fixture.current = state();
  await advance(5000);
  expect(await settings().findByText("Проверка завершена")).toBeTruthy();
  expect(button("Проверить изменения сейчас").disabled).toBe(false);
  expect(actions("submit")).toEqual([]);
});

it("stops automatic status requests after ten minutes and permits a manual status check", async () => {
  jest.useFakeTimers();
  const fixture = serve(state({ status: "running" }));
  await openSettings();
  const initialChecks = actions("check").length;
  for (let count = 0; count < 119; count++) {
    await advance(5000);
  }
  expect(actions("check")).toHaveLength(initialChecks + 119);
  expect(
    settings().queryByText(
      "Automatic updates stopped. Check the status again.",
    ),
  ).toBeNull();
  await advance(5000);
  // Wait for the final request's status to be rendered.
  await settings().findByText(
    "Automatic updates stopped. Check the status again.",
  );
  expect(actions("check")).toHaveLength(initialChecks + 120);
  await advance(15000);
  expect(actions("check")).toHaveLength(initialChecks + 120);

  fixture.current = state();
  fireEvent.click(button("Check again"));
  expect(await settings().findByText("Scan complete")).toBeTruthy();
  expect(button("Check changes now").disabled).toBe(false);
});

it("waits for the fresh key check after submission and retains the original provider response", async () => {
  const fixture = serve(state());
  let finishRefresh!: (data: IIndexingCheck) => void;
  const refreshed = new Promise<IIndexingCheck>((resolve) => {
    finishRefresh = resolve;
  });
  await openSettings();
  fixture.check = () => refreshed;
  fixture.submit = (urls) => ({
    key: "verified",
    status: 503,
    submitted: urls,
    skipped: [],
  });
  fireEvent.click(settings().getByRole("checkbox", { name: pendingUrl }));
  fireEvent.click(button("Send to IndexNow (1)"));
  expect(
    (
      (await settings().findByRole("button", {
        name: "Checking and sending…",
      })) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(await settings().findByText(/HTTP 503/)).toBeTruthy();
  expect(button("Checking and sending…").disabled).toBe(true);

  await act(async () => finishRefresh({ ...state(), key: "invalid" }));
  expect(
    await settings().findByText(
      "Check the key format and make sure API and Host use the same value.",
    ),
  ).toBeTruthy();
  expect(
    settings().queryByRole("button", { name: /Send to IndexNow/ }),
  ).toBeNull();
  expect(settings().getByText(/HTTP 503.*Service unavailable/)).toBeTruthy();
  expect(settings().getByText(pendingUrl)).toBeTruthy();
  expect(button("Check changes now").disabled).toBe(true);
});

it.each([
  [
    "en",
    undefined,
    "Send to IndexNow (1)",
    "The request was not sent. Submissions are temporarily paused.",
    "Submissions can resume after",
  ],
  [
    "ru",
    undefined,
    "Отправить в IndexNow (1)",
    "Запрос не отправлен. Действует пауза перед следующей отправкой.",
    "Следующая отправка возможна после",
  ],
  [
    "en",
    429,
    "Send to IndexNow (1)",
    "HTTP 429 · Too many requests. Try again later.",
    "Submissions can resume after",
  ],
] as const)(
  "shows the %s cooldown (provider status %s) and unlocks submission at the deadline",
  async (language, status, sendText, message, deadlineText) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-19T01:00:00Z"));
    const retryAt = "2026-12-20T01:00:00Z";
    const fixture = serve(state());
    const acceptSubmission = fixture.submit;
    fixture.submit = () => {
      fixture.current = state({ retryAt });
      return { key: "verified", status, submitted: [], skipped: [], retryAt };
    };
    await openSettings(language);
    fireEvent.click(settings().getByRole("checkbox", { name: pendingUrl }));
    fireEvent.click(button(sendText));
    expect(await settings().findByText(message)).toBeTruthy();
    expect(
      await settings().findByRole("button", { name: sendText }),
    ).toBeTruthy();
    const deadlines = settings().getAllByText(new RegExp(deadlineText));
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0].querySelector("time")?.getAttribute("datetime")).toBe(
      retryAt,
    );
    if (!status) expect(settings().queryByText(/HTTP 429/)).toBeNull();
    expect(button(sendText).disabled).toBe(true);

    fixture.current = state();
    fixture.submit = acceptSubmission;
    const checksDuringCooldown = actions("check").length;
    const untilDeadline = Date.parse(retryAt) - Date.now();
    await advance(untilDeadline - 1);
    expect(button(sendText).disabled).toBe(true);
    expect(actions("check")).toHaveLength(checksDuringCooldown);
    expect(actions("submit")).toEqual([
      { action: "submit", urls: [pendingUrl] },
    ]);
    await advance(1);
    await waitFor(() => expect(button(sendText).disabled).toBe(false));
    fireEvent.click(button(sendText));
    expect(await settings().findByText(/HTTP 202/)).toBeTruthy();
    expect(actions("submit")).toEqual([
      { action: "submit", urls: [pendingUrl] },
      { action: "submit", urls: [pendingUrl] },
    ]);
    expect(actions("scan")).toEqual([]);
  },
);
