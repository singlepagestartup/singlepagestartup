/** @jest-environment jsdom */
import { act, fireEvent, render, screen } from "@testing-library/react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from "react";
import type {
  IIndexingCheck,
  IIndexingScan,
  IIndexingSubmission,
} from "@sps/host/models/page/sdk/model";
import { Indexing } from "./Indexing";

const mockCheck = {
  data: undefined as IIndexingCheck | undefined,
  isFetching: false,
  isError: false,
  refetch: jest.fn(),
};
const mockScan = {
  mutate: jest.fn(),
  reset: jest.fn(),
  isPending: false,
  isError: false,
};
const mockSubmit = {
  mutateAsync: jest.fn(),
  reset: jest.fn(),
  isPending: false,
  isError: false,
  data: undefined as IIndexingSubmission | undefined,
};

jest.mock("@sps/host/models/page/sdk/client", () => ({
  api: {
    checkIndexing: () => mockCheck,
    scanIndexing: () => mockScan,
    submitIndexing: () => mockSubmit,
    indexingPages: () => ({
      data: { urls: ["https://site.test/en/catalog"], total: 1 },
    }),
  },
}));
jest.mock("@sps/shared-utils", () => ({
  INDEXNOW_BATCH_SIZE: 10,
  INDEXING_PAGE_SIZE: 50,
  securityNotificationTopicSlug: "security",
  securityNotificationTemplateSlugs: { telegram: "telegram", email: "email" },
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({
    children,
    disabled,
    onClick,
    type,
  }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button disabled={disabled} onClick={onClick} type={type}>
      {children}
    </button>
  ),
  Card: ({ children }: { children: ReactNode }) => (
    <section>{children}</section>
  ),
  Input: (props: InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
  Checkbox: ({
    checked,
    disabled,
    onCheckedChange,
    "aria-label": label,
  }: {
    checked: boolean;
    disabled: boolean;
    onCheckedChange: () => void;
    "aria-label": string;
  }) => (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={onCheckedChange}
    />
  ),
}));

const pendingUrl = "https://site.test/en/blog/new";
function check(scan: Partial<IIndexingScan> = {}): IIndexingCheck {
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
      pending: 1,
      pendingUrls: [pendingUrl],
      ...scan,
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCheck.data = undefined;
  mockCheck.refetch.mockReset().mockResolvedValue(undefined);
  mockSubmit.data = undefined;
  mockSubmit.mutateAsync
    .mockReset()
    .mockResolvedValue({ key: "verified", submitted: [], skipped: [] });
  mockCheck.isFetching = false;
  mockCheck.isError = false;
  mockScan.isPending = false;
  mockScan.isError = false;
  mockSubmit.isPending = false;
  mockSubmit.isError = false;
});

afterEach(() => jest.useRealTimers());

it("selects a pending URL for early explicit submission without starting another scan", async () => {
  const { rerender } = render(<Indexing language="en" />);
  fireEvent.click(screen.getByRole("button", { name: "Check site" }));
  expect(mockCheck.refetch).toHaveBeenCalledTimes(1);
  mockCheck.data = check();
  rerender(<Indexing language="en" />);
  expect(screen.getByText("Daily at 04:00 MSK")).toBeTruthy();
  expect(screen.getByText("39 / 40")).toBeTruthy();
  expect(screen.getByText("Pending submission")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: pendingUrl }));
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Send to IndexNow (1)" }),
    ),
  );
  expect(mockSubmit.mutateAsync).toHaveBeenCalledWith([pendingUrl]);
  expect(mockScan.mutate).not.toHaveBeenCalled();
});

it("starts a scan without submission, polls only during the run, and stops on completion", () => {
  jest.useFakeTimers();
  mockCheck.data = check({ status: "idle", baseline: true });
  const { rerender, unmount } = render(<Indexing language="en" />);
  expect(
    screen.getByText(
      "The first scan saves the baseline without submitting all pages.",
    ),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Check changes now" }));
  expect(mockScan.mutate).toHaveBeenCalledTimes(1);
  expect(mockSubmit.mutateAsync).not.toHaveBeenCalled();
  mockCheck.data = check({ status: "running" });
  rerender(<Indexing language="en" />);
  expect(
    (
      screen.getByRole("button", {
        name: "Check changes now",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: pendingUrl }));
  expect(
    (
      screen.getByRole("button", {
        name: "Send to IndexNow (1)",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  act(() => jest.advanceTimersByTime(5000));
  expect(mockCheck.refetch).toHaveBeenCalledTimes(1);
  mockCheck.data = check({ status: "complete" });
  rerender(<Indexing language="en" />);
  act(() => jest.advanceTimersByTime(15000));
  expect(mockCheck.refetch).toHaveBeenCalledTimes(1);
  expect(
    (
      screen.getByRole("button", {
        name: "Send to IndexNow (1)",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  mockCheck.data = check({ status: "running" });
  rerender(<Indexing language="en" />);
  unmount();
  act(() => jest.advanceTimersByTime(15000));
  expect(mockCheck.refetch).toHaveBeenCalledTimes(1);
});

it("shows the failure and retry action in Russian", () => {
  mockCheck.data = check({ status: "failed", error: "interrupted" });
  render(<Indexing language="ru" />);
  expect(
    screen.getByText("Проверка прервана. Запустите её ещё раз."),
  ).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "Повторить проверку изменений" }),
  );
  expect(mockScan.mutate).toHaveBeenCalledTimes(1);
});

it("stops automatic status requests after the bounded monitoring period", () => {
  jest.useFakeTimers();
  mockCheck.data = check({ status: "running" });
  render(<Indexing language="en" />);
  for (let count = 0; count < 120; count++) {
    act(() => jest.advanceTimersByTime(5000));
  }
  expect(mockCheck.refetch).toHaveBeenCalledTimes(120);
  expect(
    screen.getByText("Automatic updates stopped. Check the status again."),
  ).toBeTruthy();
  act(() => jest.advanceTimersByTime(15000));
  expect(mockCheck.refetch).toHaveBeenCalledTimes(120);
});

it("waits for the fresh key check after a submission and keeps the original response", async () => {
  mockCheck.data = check();
  let finishRefresh!: () => void;
  mockCheck.refetch.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finishRefresh = resolve;
      }),
  );
  const result: IIndexingSubmission = {
    key: "verified",
    status: 503,
    submitted: [pendingUrl],
    skipped: [],
  };
  mockSubmit.mutateAsync.mockResolvedValue(result);
  const { rerender } = render(<Indexing language="en" />);
  fireEvent.click(screen.getByRole("checkbox", { name: pendingUrl }));
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Send to IndexNow (1)" }),
    );
  });
  expect(
    (
      screen.getByRole("button", {
        name: "Checking and sending…",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(mockCheck.refetch).toHaveBeenCalledTimes(1);
  mockSubmit.data = result;
  mockCheck.data = { ...check(), key: "invalid" };
  await act(async () => {
    finishRefresh();
    rerender(<Indexing language="en" />);
  });
  expect(
    screen.queryByRole("button", { name: "Send to IndexNow (1)" }),
  ).toBeNull();
  expect(
    screen.getByText(
      "Check the key format and make sure API and Host use the same value.",
    ),
  ).toBeTruthy();
  expect(screen.getByText(/HTTP 503/)).toBeTruthy();
  expect(
    (
      screen.getByRole("button", {
        name: "Check changes now",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});

it.each([
  [
    "en",
    "Send to IndexNow (1)",
    "The request was not sent. Submissions are temporarily paused.",
    "Submissions can resume after",
  ],
  [
    "ru",
    "Отправить в IndexNow (1)",
    "Запрос не отправлен. Действует пауза перед следующей отправкой.",
    "Следующая отправка возможна после",
  ],
] as const)(
  "shows the cooldown without claiming a provider request in %s",
  (language, sendText, message, deadlineText) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-19T01:00:00Z"));
    const retryAt = "2026-12-20T01:00:00Z";
    mockCheck.data = check({ retryAt });
    mockSubmit.data = { key: "verified", submitted: [], skipped: [], retryAt };
    const { rerender } = render(<Indexing language={language} />);
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getAllByText(new RegExp(deadlineText))).toHaveLength(1);
    expect(screen.queryByText(/HTTP 429/)).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: pendingUrl }));
    expect(
      (screen.getByRole("button", { name: sendText }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    act(() => jest.advanceTimersByTime(86_400_000));
    expect(mockCheck.refetch).toHaveBeenCalledTimes(1);
    mockCheck.data = check();
    rerender(<Indexing language={language} />);
    expect(
      (screen.getByRole("button", { name: sendText }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  },
);
