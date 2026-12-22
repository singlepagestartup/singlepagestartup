/** @jest-environment jsdom */
/** BDD: a loaded File opens a modal without another metadata request; text is lazy. */
import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
const mockMetadata = jest.fn(() => {
  throw new Error("Unexpected metadata read");
});
const mockText = jest.fn();
const mockProvider = jest.fn(({ children }: any) => children);
const mockDownload = jest.fn();
const mockRender = jest.fn(() => ({
  promise: Promise.resolve(),
  cancel: jest.fn(),
}));
jest.mock("pdfjs-dist/webpack.mjs", () => ({
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 2,
      getPage: async () => ({
        getViewport: ({ scale }: any) => ({
          width: 600 * scale,
          height: 800 * scale,
        }),
        render: () => mockRender(),
      }),
    }),
    destroy: jest.fn(),
  }),
}));
jest.mock("@sps/file-storage/models/file/sdk/client", () => ({
  Provider: (props: any) => mockProvider(props),
  api: {
    findById: () => mockMetadata(),
    previewText: (props: any) => mockText(props),
    download: (props: any) => mockDownload(props),
  },
}));
jest.mock("@sps/file-storage/models/file/sdk/server", () => ({ api: {} }));
import { Component as FileStorageFile } from "@sps/file-storage/models/file/frontend/component";
import * as attachmentReader from "./client";

const file = {
  id: "stored-file",
  file: "/file-storage/static/brief.md",
  adminTitle: "Brief.md",
  mimeType: "text/markdown",
  extension: "md",
};
beforeEach(() => {
  jest.clearAllMocks();
  mockText.mockReturnValue({
    data: "# Saved brief\n\n**Project notes**",
    isPending: false,
    isError: false,
  });
  mockDownload.mockResolvedValue({
    arrayBuffer: async () => new ArrayBuffer(4),
  });
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
});

it("reads stored Markdown only on open, switches to source, closes and restores focus", async () => {
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        layout: "row",
        data: file,
      } as any)}
    />,
  );
  expect(mockText).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
  expect(mockProvider).not.toHaveBeenCalled();
  const trigger = screen.getByRole("button", { name: "Preview Brief.md" });
  expect(within(trigger).getByText("MD")).toBeTruthy();
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Brief.md" });
  expect(
    within(dialog).getByRole("heading", { name: "Saved brief" }),
  ).toBeTruthy();
  expect(mockText).toHaveBeenCalledWith({ file });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Source" }),
  );
  expect(within(dialog).getByText(/# Saved brief/).tagName).toBe("PRE");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Close" }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("passes only display inputs from the loaded server record to the client reader", () => {
  const authorization = "server-only credential";
  const clientPayloads: string[] = [];
  const Client = attachmentReader.default;
  const reader = jest
    .spyOn(attachmentReader, "default")
    .mockImplementation((props) => {
      clientPayloads.push(JSON.stringify(props));
      return <Client {...props} />;
    });
  try {
    render(
      <FileStorageFile
        {...({
          isServer: true,
          variant: "attachment-ai-chat",
          dataSource: "props",
          data: file,
          language: "ru",
          apiProps: {
            options: { headers: { Authorization: authorization } },
            reactQueryOptions: { select: jest.fn() },
          },
        } as any)}
      />,
    );
    expect(mockText).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Открыть Brief.md" }));
    expect(screen.getByRole("heading", { name: "Saved brief" })).toBeTruthy();
    const clientPayload = clientPayloads.join("\n");
    expect(clientPayload).not.toBe("");
    expect(clientPayload).not.toContain(authorization);
    expect(clientPayload).not.toContain("reactQueryOptions");
    expect(mockText).toHaveBeenCalledWith({ file });
    expect(mockMetadata).not.toHaveBeenCalled();
    expect(mockProvider).not.toHaveBeenCalled();
  } finally {
    reader.mockRestore();
  }
});

it("shows the text loading state only after opening the preview", () => {
  mockText.mockReturnValue({ isPending: true, isError: false });
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: file,
        language: "ru",
      } as any)}
    />,
  );
  expect(screen.queryByRole("status")).toBeNull();
  expect(mockText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Открыть Brief.md" }));
  expect(screen.getByRole("status").textContent).toBe(
    "Загрузка предпросмотра…",
  );
});

it("renders PDF pages with zoom through the byte SDK without text or metadata reads", async () => {
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: {
          ...file,
          file: "/guide.pdf",
          adminTitle: "Guide.pdf",
          extension: "pdf",
          mimeType: "application/pdf",
        },
      } as any)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Preview Guide.pdf" }));
  await waitFor(() => expect(screen.getByText("Page 1 of 2")).toBeTruthy());
  expect(mockDownload.mock.calls[0][0]).toEqual({
    src: expect.stringMatching(/\/public\/guide.pdf$/),
    signal: expect.any(AbortSignal),
  });
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  await waitFor(() =>
    expect(screen.getByRole("img", { name: "Page 2: Guide.pdf" })).toBeTruthy(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  expect(screen.getByText("125%")).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(screen.queryByRole("link", { name: "Open original" })).toBeNull();
  expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
  expect(mockText).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("opens images with zoom", () => {
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: {
          ...file,
          file: "/photo.png",
          adminTitle: "Photo.png",
          extension: "png",
          mimeType: "image/png",
        },
      } as any)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Preview Photo.png" }));
  expect(screen.getByRole("img", { name: "Photo.png" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  expect(screen.getByText("150%")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("downloads a legacy SVG as an opaque file without opening a preview", async () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const create = jest.fn(() => "blob:svg-fixture");
  const revoke = jest.fn();
  const downloaded = jest.fn();
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
  const click = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      downloaded(this.href, this.download);
    });
  jest.useFakeTimers();
  try {
    mockDownload.mockResolvedValueOnce(
      new Blob(["<svg />"], { type: "image/svg+xml" }),
    );
    const { container } = render(
      <FileStorageFile
        {...({
          isServer: false,
          variant: "attachment-ai-chat",
          dataSource: "props",
          data: {
            ...file,
            file: "/renamed.bin",
            adminTitle: "Logo.svg",
            mimeType: "image/svg+xml; charset=utf-8",
          },
        } as any)}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Download Logo.svg" });
    expect(within(trigger).getByText("SVG")).toBeTruthy();
    expect(container.querySelector("a, iframe, object, embed, img")).toBeNull();
    expect(mockDownload).not.toHaveBeenCalled();
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(downloaded).toHaveBeenCalledWith("blob:svg-fixture", "Logo.svg"),
    );
    expect(mockDownload).toHaveBeenCalledWith({
      src: expect.stringMatching(/\/public\/renamed\.bin$/),
      signal: expect.any(AbortSignal),
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "application/octet-stream" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mockText).not.toHaveBeenCalled();
  } finally {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    click.mockRestore();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  }
});

it("identifies unavailable file records without rendering an action", () => {
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: { ...file, mimeType: "application/x-knowledge-unavailable" },
      } as any)}
    />,
  );
  expect(screen.getByText("Brief.md")).toBeTruthy();
  expect(screen.getByText("File unavailable")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});

it("can move past a PDF page that failed to render", async () => {
  mockRender.mockImplementationOnce(() => ({
    promise: Promise.reject(new Error("Invalid page")),
    cancel: jest.fn(),
  }));
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: {
          ...file,
          file: "/guide.pdf",
          adminTitle: "Guide.pdf",
          extension: "pdf",
          mimeType: "application/pdf",
        },
      } as any)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Preview Guide.pdf" }));
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain(
      "page could not be displayed",
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("img", { name: "Page 2: Guide.pdf" })).toBeTruthy();
});

it("shows a readable error and a retry while keeping the original available", () => {
  const retry = jest.fn();
  mockText.mockReturnValue({
    isPending: false,
    isError: true,
    error: { message: "File unavailable" },
    refetch: retry,
  });
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: file,
      } as any)}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Preview Brief.md" }));
  expect(screen.getByRole("alert").textContent).toBe("File unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("link", { name: "Open original" })).toBeNull();
  expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
});

it("loads stored HTML only after opening and keeps its executable markup outside the chat document", () => {
  const html = '<script id="from-upload">window.fromUpload = true</script>';
  const stored = {
    ...file,
    file: "/stored/page.htm",
    adminTitle: "Demo",
    mimeType: "",
    extension: "",
  };
  mockText.mockReturnValue({ data: html, isPending: false, isError: false });
  render(
    <FileStorageFile
      {...({
        isServer: false,
        variant: "attachment-ai-chat",
        dataSource: "props",
        data: stored,
      } as any)}
    />,
  );
  expect(mockText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Preview Demo" }));
  expect(mockText).toHaveBeenCalledWith({ file: stored });
  const frame = screen.getByTitle("HTML preview");
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
  const wrapper = new DOMParser().parseFromString(
    frame.getAttribute("srcdoc")!,
    "text/html",
  );
  const inner = wrapper.querySelector("iframe")!;
  expect(inner.getAttribute("sandbox")).toBe("allow-scripts");
  expect(inner.src).toBe(
    "data:text/html;charset=utf-8," + encodeURIComponent(html),
  );
  const policy = wrapper
    .querySelector('meta[http-equiv="Content-Security-Policy"]')!
    .getAttribute("content")!;
  const rules = policy.split("; ");
  const imageSources = rules
    .find((rule) => rule.startsWith("img-src "))!
    .split(" ");
  expect(imageSources).toEqual(
    expect.arrayContaining(["data:", "blob:", "https:"]),
  );
  expect(imageSources).not.toContain("http:");
  const scripts = rules.find((rule) => rule.startsWith("script-src "))!;
  expect(scripts.split(" ")).not.toContain("https:");
  expect(policy).toContain("frame-src data:");
  expect(policy).toContain("connect-src 'none'");
  expect(screen.queryByRole("link", { name: "Open original" })).toBeNull();
  expect(document.getElementById("from-upload")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Source" }));
  expect(screen.getByText(html).tagName).toBe("PRE");
  expect(screen.queryByTitle("HTML preview")).toBeNull();
});
