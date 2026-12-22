/** @jest-environment jsdom */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { FILE_PREVIEW_TEXT_MAX_BYTES } from "@sps/shared-utils";
import { PrivateMessageAttachments } from "./PrivateMessageAttachments";

const mockDownload = jest.fn();
const mockPdfDocument = jest.fn();
jest.mock("pdfjs-dist/webpack.mjs", () => ({
  getDocument: (...args: unknown[]) => mockPdfDocument(...args),
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  privateMediaPath: jest.requireActual(
    "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/private-media",
  ).privateMediaPath,
  api: {
    privateMediaDownload: (...args: unknown[]) => mockDownload(...args),
  },
}));

it("shows the filename and uses only an authenticated download for a script", () => {
  const download = jest.fn();
  const anchorClick = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      download(this.getAttribute("href"), this.download);
    });
  try {
    const { container } = render(
      <PrivateMessageAttachments
        subjectId="buyer"
        threadId="thread"
        messageId="message"
        attachments={[{ id: "file", name: "preview.js" }]}
        language="en"
      />,
    );
    expect(container.querySelector("a, iframe, object, embed, img")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Preview preview.js" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("link")).toBeNull();
    expect(document.querySelector("iframe, object, embed, img")).toBeNull();
    fireEvent.click(
      dialog.getByRole("button", {
        name: "Download",
      }),
    );
    expect(download).toHaveBeenCalledWith(
      "/api/private-media/work/buyer/thread/message/file",
      "preview.js",
    );
    expect(mockDownload).not.toHaveBeenCalled();
  } finally {
    anchorClick.mockRestore();
  }
});

const scope = {
  subjectId: "employee",
  threadId: "training-thread",
  messageId: "training-message",
  language: "en",
};
const orderScope = {
  subjectId: "buyer",
  threadId: "order-thread",
  messageId: "order-document-message",
  language: "en",
};

const originalCreateUrl = URL.createObjectURL;
const originalRevokeUrl = URL.revokeObjectURL;

describe("protected media", () => {
  beforeEach(() => {
    mockDownload.mockReset();
    URL.createObjectURL = jest.fn(() => "blob:authorized-media");
    URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => {
    cleanup();
    URL.createObjectURL = originalCreateUrl;
    URL.revokeObjectURL = originalRevokeUrl;
  });

  it("opens an older image with only an ID and name using the signed-in subject's original message", async () => {
    mockDownload.mockResolvedValue(
      new Blob(
        [
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5FsAAAAASUVORK5CYII=",
            "base64",
          ),
        ],
        { type: "application/octet-stream" },
      ),
    );
    const { container, unmount } = render(
      <PrivateMessageAttachments
        {...scope}
        attachments={[{ id: "file", name: "Reference.png" }]}
      />,
    );
    await waitFor(() =>
      expect(container.querySelector("img")?.getAttribute("src")).toBe(
        "blob:authorized-media",
      ),
    );
    expect(mockDownload).toHaveBeenCalledWith(
      expect.objectContaining({
        target: [
          "work",
          "employee",
          "training-thread",
          "training-message",
          "file",
        ],
        signal: expect.any(AbortSignal),
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Preview Reference.png" }),
    );
    const dialog = within(
      screen.getByRole("dialog", { name: "Reference.png" }),
    );
    expect(
      dialog.getByRole("img", { name: "Reference.png" }).getAttribute("src"),
    ).toBe("blob:authorized-media");
    expect(dialog.queryByRole("link")).toBeNull();
    expect(mockDownload).toHaveBeenCalledTimes(1);
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:authorized-media");
  });

  it("plays media from the task workspace in the Files sidebar using the scoped downloader", async () => {
    const download = jest.fn().mockResolvedValue(
      new Blob([Uint8Array.of(0, 0, 0, 24), "ftypisom"], {
        type: "application/octet-stream",
      }),
    );
    const { container } = render(
      <PrivateMessageAttachments
        {...scope}
        subjectId="manager"
        layout="rail"
        language="en"
        onDownload={download}
        attachments={[
          { id: "clip", name: "Walkthrough.mp4", mimeType: "video/mp4" },
        ]}
      />,
    );
    expect(download).not.toHaveBeenCalled();
    const trigger = screen.getByRole("button", {
      name: "Play Walkthrough.mp4",
    });
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(
        document.querySelector("video[controls]")?.getAttribute("src"),
      ).toBe("blob:authorized-media"),
    );
    expect(download).toHaveBeenCalledWith(
      "training-message",
      "clip",
      expect.any(AbortSignal),
      undefined,
    );
    expect(mockDownload).not.toHaveBeenCalled();
    expect(container.querySelector("a[href]")).toBeNull();
  });

  it.each([
    ["chat", "/api/private-media/files/clip"],
    [
      undefined,
      "/api/private-media/work/employee/training-thread/training-message/clip",
    ],
  ] as const)(
    "plays %s media only through its authenticated stream",
    (source, path) => {
      const { container } = render(
        <PrivateMessageAttachments
          {...scope}
          layout="rail"
          attachments={[
            {
              id: "clip",
              name: "Walkthrough.mp4",
              mimeType: "video/mp4",
              source,
            },
          ]}
        />,
      );
      expect(container.querySelector("video[src]")).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: "Play Walkthrough.mp4" }),
      );
      expect(
        container.querySelector("video[controls]")?.getAttribute("src"),
      ).toBe(path);
      expect(container.querySelector("a[href]")).toBeNull();
      expect(mockDownload).not.toHaveBeenCalled();
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    },
  );

  it("reads protected HTML only when opened and displays it in the sandboxed viewer", async () => {
    const source = "<h1>Release notes</h1>";
    mockDownload.mockResolvedValue(
      new Blob([source], { type: "application/octet-stream" }),
    );
    render(
      <PrivateMessageAttachments
        {...scope}
        attachments={[{ id: "notes", name: "Notes.html" }]}
      />,
    );
    expect(mockDownload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Preview Notes.html" }));
    const dialog = within(screen.getByRole("dialog", { name: "Notes.html" }));
    const frame = await dialog.findByTitle("HTML preview");
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(screen.queryByRole("heading", { name: "Release notes" })).toBeNull();
    expect(mockDownload).toHaveBeenCalledWith(
      expect.objectContaining({
        target: [
          "work",
          "employee",
          "training-thread",
          "training-message",
          "notes",
        ],
        signal: expect.any(AbortSignal),
        maxBytes: 2 * 1024 * 1024,
      }),
    );
    fireEvent.click(dialog.getByRole("button", { name: "Source" }));
    expect(dialog.queryByTitle("HTML preview")).toBeNull();
    expect(dialog.getByText(source).tagName).toBe("PRE");
    fireEvent.click(dialog.getByRole("button", { name: "Preview" }));
    expect(dialog.getByTitle("HTML preview").getAttribute("sandbox")).toBe(
      "allow-scripts",
    );
    expect(dialog.queryByText(source)).toBeNull();
  });

  it("previews the delivered business brief and downloads the original only from the viewer", async () => {
    const bytes = Uint8Array.of(1, 2, 3).buffer;
    mockPdfDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getViewport: () => ({ width: 600, height: 800 }),
          render: () => ({ promise: Promise.resolve(), cancel: jest.fn() }),
        }),
      }),
      destroy: jest.fn(),
    });
    mockDownload.mockResolvedValue(
      Object.assign(new Blob([bytes], { type: "application/octet-stream" }), {
        arrayBuffer: async () => bytes,
      }),
    );
    const resizeObserver = global.ResizeObserver;
    global.ResizeObserver = jest.fn(() => ({
      observe: jest.fn(),
      disconnect: jest.fn(),
    })) as unknown as typeof ResizeObserver;
    const download = jest.fn();
    const anchorClick = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        download(this.getAttribute("href"), this.download);
      });
    jest.useFakeTimers();
    try {
      render(
        <PrivateMessageAttachments
          {...orderScope}
          attachments={[
            {
              id: "result",
              name: "business-brief.pdf",
              mimeType: "application/pdf",
            },
          ]}
        />,
      );
      expect(mockDownload).not.toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: "Preview business-brief.pdf" }),
      );
      const dialog = within(
        screen.getByRole("dialog", { name: "business-brief.pdf" }),
      );
      expect(dialog.getByRole("status").textContent).toBe("Loading PDF…");
      expect(await dialog.findByText("Page 1 of 1")).toBeTruthy();
      await waitFor(() => expect(dialog.queryByRole("status")).toBeNull());
      expect(
        dialog.getByRole("img", { name: "Page 1: business-brief.pdf" }),
      ).toBeTruthy();
      expect(dialog.queryByRole("alert")).toBeNull();
      expect(download).not.toHaveBeenCalled();
      fireEvent.click(dialog.getByRole("button", { name: "Download" }));
      await waitFor(() =>
        expect(download).toHaveBeenCalledWith(
          "/api/private-media/work/buyer/order-thread/order-document-message/result",
          "business-brief.pdf",
        ),
      );

      expect(dialog.queryByRole("link")).toBeNull();
      const request = {
        target: [
          "work",
          orderScope.subjectId,
          orderScope.threadId,
          orderScope.messageId,
          "result",
        ],
        signal: expect.any(AbortSignal),
        maxBytes: undefined,
      };
      expect(mockDownload.mock.calls).toEqual([[request]]);
      fireEvent.click(dialog.getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
    } finally {
      act(() => jest.runOnlyPendingTimers());
      jest.useRealTimers();
      global.ResizeObserver = resizeObserver;
      anchorClick.mockRestore();
    }
  });

  it("renders a protected order TXT document as plain text", async () => {
    const text = "<strong>Full brief draft</strong>";
    mockDownload.mockResolvedValue(
      new Blob([text], { type: "application/octet-stream" }),
    );
    render(
      <PrivateMessageAttachments
        {...orderScope}
        attachments={[{ id: "draft", name: "brief-draft.txt" }]}
      />,
    );
    expect(mockDownload).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Preview brief-draft.txt" }),
    );
    expect((await screen.findByText(text)).tagName).toBe("PRE");
    expect(mockDownload).toHaveBeenCalledWith({
      target: [
        "work",
        orderScope.subjectId,
        orderScope.threadId,
        orderScope.messageId,
        "draft",
      ],
      signal: expect.any(AbortSignal),
      maxBytes: FILE_PREVIEW_TEXT_MAX_BYTES,
    });
  });

  it("discards an in-flight thumbnail when the signed-in subject changes", async () => {
    let resolveFirst!: (blob: Blob) => void;
    mockDownload.mockImplementationOnce(
      () =>
        new Promise<Blob>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    mockDownload.mockRejectedValueOnce(new Error("Forbidden"));
    const attachment = [{ id: "file", name: "Original.png" }];
    const { container, rerender } = render(
      <PrivateMessageAttachments
        {...scope}
        attachments={attachment}
        layout="rail"
      />,
    );
    await waitFor(() => expect(mockDownload).toHaveBeenCalledTimes(1));
    const signal = mockDownload.mock.calls[0][0].signal as AbortSignal;
    rerender(
      <PrivateMessageAttachments
        {...scope}
        attachments={attachment}
        layout="rail"
        subjectId="other"
      />,
    );
    await waitFor(() => expect(mockDownload).toHaveBeenCalledTimes(2));
    expect(mockDownload.mock.calls.map(([request]) => request.target)).toEqual([
      ["work", "employee", "training-thread", "training-message", "file"],
      ["work", "other", "training-thread", "training-message", "file"],
    ]);
    expect(signal.aborted).toBe(true);
    await act(async () =>
      resolveFirst(new Blob(["fixture"], { type: "image/png" })),
    );
    expect(container.querySelector("img[src],a[href]")).toBeNull();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});

it("reveals six photos at a time and keeps documents visible", () => {
  const photos = Array.from({ length: 14 }, (_, i) => ({
    id: String(i),
    name: `photo-${i}.jpg`,
    mimeType: "image/jpeg",
  }));
  render(
    <PrivateMessageAttachments
      {...scope}
      attachments={[{ id: "notes", name: "brief.txt" }, ...photos]}
    />,
  );
  for (const photo of photos.slice(0, 6)) {
    expect(screen.getByRole("button", { name: `Preview ${photo.name}` })).toBeTruthy();
  }
  for (const photo of photos.slice(6)) {
    expect(screen.queryByRole("button", { name: `Preview ${photo.name}` })).toBeNull();
  }
  expect(screen.getByRole("button", { name: "Preview brief.txt" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show more photos (8)" }));
  for (const photo of photos.slice(0, 12)) {
    expect(screen.getByRole("button", { name: `Preview ${photo.name}` })).toBeTruthy();
  }
  for (const photo of photos.slice(12)) {
    expect(screen.queryByRole("button", { name: `Preview ${photo.name}` })).toBeNull();
  }
  expect(screen.getByRole("button", { name: "Preview brief.txt" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show more photos (2)" }));
  for (const photo of photos) {
    expect(screen.getByRole("button", { name: `Preview ${photo.name}` })).toBeTruthy();
  }
  expect(screen.getByRole("button", { name: "Preview brief.txt" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Show more photos/ })).toBeNull();
});
