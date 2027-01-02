/** @jest-environment jsdom */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { FILE_PREVIEW_TEXT_MAX_BYTES } from "@sps/shared-utils";
import { FilePreview } from "./index";

const png = new Blob(
  [
    Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6/ccAAAAASUVORK5CYII=",
      ),
      (c) => c.charCodeAt(0),
    ),
  ],
  { type: "application/octet-stream" },
);
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalObserver = global.IntersectionObserver;

beforeEach(() => {
  URL.createObjectURL = jest.fn(() => "blob:fixture");
  URL.revokeObjectURL = jest.fn();
});
afterEach(() => {
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  global.IntersectionObserver = originalObserver;
});

it("uses localized public text without treating the title as a filename", () => {
  render(
    <FilePreview
      name="photo.png"
      displayName="Image no. 2"
      imageAlt="A library"
      imageTitle="Image no. 2"
      mimeType="image/png"
      src="https://example.test/photo.png"
      layout="row"
    />,
  );
  const image = screen.getByAltText("A library");
  expect(image.getAttribute("title")).toBe("Image no. 2");
  fireEvent.click(screen.getByRole("button", { name: "Preview Image no. 2" }));
  expect(screen.getByRole("dialog").querySelector("img")?.alt).toBe(
    "A library",
  );
});

it.each([
  ["video.mp4", "video/mp4", "video"],
  ["audio.wav", "audio/wav", "audio"],
])(
  "plays an authenticated %s stream without reading it as a preview Blob",
  (name, mimeType, tag) => {
    const read = jest.fn(async () => png);
    const src = "/api/private-media/files/example";
    const { container } = render(
      <FilePreview
        name={name}
        mimeType={mimeType}
        streamSrc={src}
        onDownload={read}
        layout="rail"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: `Play ${name}` }));
    const player = container.querySelector(tag)!;
    expect(player.getAttribute("src")).toBe(src);
    expect(player.hasAttribute("controlslist")).toBe(false);
    expect(fireEvent.contextMenu(player)).toBe(true);
    expect(read).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  },
);

it("keeps a published video inline and treats the same video as a download when attached", () => {
  const src = "/public/file-storage/dynamic/publication-videos/clip.webm";
  const { container, rerender } = render(
    <FilePreview language="en" layout="inline" name="clip.webm" src={src} />,
  );
  expect(container.querySelector("video")?.getAttribute("src")).toBe(src);
  rerender(
    <FilePreview
      language="en"
      layout="row"
      availability="download-only"
      name="clip.webm"
      src={src}
      onDownload={jest.fn()}
    />,
  );
  expect(container.querySelector("video")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Download clip.webm" }),
  ).toBeTruthy();
});

it("previews the selected section video inline and switches to the saved stream", async () => {
  const localFile = new File(["0000ftypisom0000"], "section.mp4", {
    type: "video/mp4",
  });
  const { container, rerender } = render(
    <FilePreview
      name={localFile.name}
      mimeType={localFile.type}
      localFile={localFile}
      layout="inline"
    />,
  );
  await waitFor(() =>
    expect(container.querySelector("video")?.getAttribute("src")).toBe(
      "blob:fixture",
    ),
  );
  const streamSrc = "/api/private-media/files/section";
  rerender(
    <FilePreview
      name={localFile.name}
      mimeType={localFile.type}
      streamSrc={streamSrc}
      videoPlaybackOnly
      layout="inline"
    />,
  );
  const player = container.querySelector("video");
  expect(player?.getAttribute("src")).toBe(streamSrc);
  expect(player?.getAttribute("controlslist")).toBe("nodownload");
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fixture");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps playback-only video on the authorized stream in the rail and dialog", () => {
  const read = jest.fn();
  const src = "/api/private-media/files/lesson";
  render(
    <FilePreview
      name="lesson.webm"
      mimeType="video/webm"
      streamSrc={src}
      videoPlaybackOnly
      onDownload={read}
      showDownload
      layout="rail"
    />,
  );
  const checkPlayer = (root: ParentNode) => {
    const player = root.querySelector("video")!;
    expect(player.getAttribute("src")).toBe(src);
    expect(player.controls).toBe(true);
    expect(player.getAttribute("controlslist")).toBe("nodownload");
    expect(player.draggable).toBe(false);
    expect(fireEvent.contextMenu(player)).toBe(false);
    expect(fireEvent.keyDown(player, { key: "ArrowRight" })).toBe(true);
    expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
    expect(document.querySelector("a[download]")).toBeNull();
  };
  fireEvent.click(screen.getByRole("button", { name: "Play lesson.webm" }));
  checkPlayer(document);
  fireEvent.click(screen.getByRole("button", { name: "Preview lesson.webm" }));
  const dialog = screen.getByRole("dialog");
  checkPlayer(dialog);
  fireEvent.error(dialog.querySelector("video")!);
  expect(screen.getByRole("alert").textContent).toBe(
    "This video could not be played.",
  );
  expect(read).not.toHaveBeenCalled();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it.each([
  ["lesson.webm", "video/webm", undefined],
  ["lesson.mkv", "video/x-matroska", "/api/private-media/files/lesson"],
])(
  "does not fall back to downloading an unavailable video %s",
  (name, mimeType, streamSrc) => {
    const read = jest.fn();
    render(
      <FilePreview
        name={name}
        mimeType={mimeType}
        streamSrc={streamSrc}
        onDownload={read}
        videoPlaybackOnly
        layout="row"
      />,
    );
    expect(screen.getByText("File unavailable")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(read).not.toHaveBeenCalled();
  },
);

it("keeps other article attachments downloadable", () => {
  render(
    <FilePreview
      name="notes.txt"
      mimeType="text/plain"
      streamSrc="/api/private-media/files/notes"
      videoPlaybackOnly
      showDownload
    />,
  );
  expect(
    screen.getByRole("button", { name: "Download notes.txt" }),
  ).toBeTruthy();
});

it("loads a protected image when it reaches the rail, reuses it in the viewer and releases it on unmount", async () => {
  let visibility: IntersectionObserverCallback;
  global.IntersectionObserver = jest.fn((cb) => {
    visibility = cb;
    return { observe: jest.fn(), disconnect: jest.fn() };
  }) as unknown as typeof IntersectionObserver;
  const read = jest.fn(async (_signal?: AbortSignal) => png);
  const { container, unmount } = render(
    <FilePreview name="chart.png" onDownload={read} layout="rail" />,
  );
  expect(read).not.toHaveBeenCalled();
  act(() =>
    visibility(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
  await waitFor(() =>
    expect(container.querySelector("img")?.src).toBe("blob:fixture"),
  );
  act(() =>
    visibility(
      [{ isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  const trigger = screen.getByRole("button", { name: "Preview chart.png" });
  expect(trigger.textContent).toContain("PNG");
  expect(trigger.querySelector("img")?.src).toBe("blob:fixture");
  trigger.focus();
  fireEvent.click(trigger);
  expect(
    screen.getByRole("img", { name: "chart.png" }).getAttribute("src"),
  ).toBe("blob:fixture");
  fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
  expect(
    screen
      .getByRole("button", { name: "Exit full screen" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Exit full screen" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog").querySelector("img")?.src).toBe(
    "blob:fixture",
  );
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(read).toHaveBeenCalledTimes(1);
  unmount();
  expect(read.mock.calls[0][0]?.aborted).toBe(true);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fixture");
});

it("shows a message photo before a click and keeps it in the message after closing the viewer", async () => {
  global.IntersectionObserver = jest.fn(() => ({
    observe: jest.fn(),
    disconnect: jest.fn(),
  })) as unknown as typeof IntersectionObserver;
  const read = jest.fn(async () => png);
  render(<FilePreview name="cover.png" onDownload={read} layout="message" />);
  const trigger = screen.getByRole("button", { name: "Preview cover.png" });
  expect(trigger.getAttribute("aria-busy")).toBe("true");
  expect(trigger.textContent).not.toContain("Loading preview…");
  await waitFor(() =>
    expect(trigger.querySelector("img")?.src).toBe("blob:fixture"),
  );
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog").querySelector("img")?.src).toBe(
    "blob:fixture",
  );
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Preview cover.png" })
      .querySelector("img")?.src,
  ).toBe("blob:fixture");
  expect(URL.revokeObjectURL).not.toHaveBeenCalledWith("blob:fixture");
  expect(read).toHaveBeenCalledTimes(1);
});

it("aborts an old private read and ignores its late response when the reader changes", async () => {
  let resolve!: (blob: Blob) => void;
  const previous = jest.fn(
    (_signal?: AbortSignal) =>
      new Promise<Blob>((done) => {
        resolve = done;
      }),
  );
  const next = jest.fn(
    async () => new Blob(["plain fixture"], { type: "image/png" }),
  );
  const { rerender } = render(
    <FilePreview name="same.png" onDownload={previous} layout="message" />,
  );
  rerender(<FilePreview name="same.png" onDownload={next} layout="message" />);
  expect(previous.mock.calls[0][0]?.aborted).toBe(true);
  await act(async () => resolve(png));
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Preview same.png" })
        .getAttribute("aria-busy"),
    ).toBeNull(),
  );
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  expect(document.querySelector("img, video, audio, iframe")).toBeNull();
});

it.each([
  ["voice.ogg", "audio", "OggS", "message"],
  ["clip.webm", "video", "\x1a\x45\xdf\xa3", "message"],
  ["voice.ogg", "audio", "OggS", "rail"],
  ["clip.webm", "video", "\x1a\x45\xdf\xa3", "rail"],
])(
  "waits for Play on %s (%s, %s) in the %s and opens a native player in the viewer",
  async (name, tag, bytes, layout) => {
    const read = jest.fn(
      async () => new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))]),
    );
    const { container, unmount } = render(
      <FilePreview
        name={name}
        layout={layout as "message" | "rail"}
        onDownload={read}
      />,
    );
    expect(read).not.toHaveBeenCalled();
    if (layout === "rail") {
      fireEvent.click(screen.getByRole("button", { name: `Play ${name}` }));
      await waitFor(() =>
        expect(container.querySelector(tag)?.hasAttribute("controls")).toBe(
          true,
        ),
      );
    } else {
      expect(screen.queryByRole("button", { name: `Play ${name}` })).toBeNull();
    }
    fireEvent.click(screen.getByRole("button", { name: `Preview ${name}` }));
    await waitFor(() =>
      expect(
        screen.getByRole("dialog").querySelector(tag)?.getAttribute("src"),
      ).toBe("blob:fixture"),
    );
    expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(1);
    unmount();
  },
);

it("reads private HTML on open, with a byte limit and the sandboxed renderer", async () => {
  const read = jest.fn(async () => new Blob(["<p>Shared notes</p>"]));
  render(<FilePreview name="notes.html" layout="message" onDownload={read} />);
  expect(read).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Preview notes.html" }));
  const iframe = await screen.findByTitle("HTML preview");
  expect(iframe.getAttribute("sandbox")).toBe("allow-scripts");
  expect(read).toHaveBeenCalledWith(
    expect.any(AbortSignal),
    FILE_PREVIEW_TEXT_MAX_BYTES,
  );
  expect(screen.queryByText("Shared notes")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
});

it("offers the original download when private text exceeds the limit", async () => {
  const read = jest.fn(
    async () => new Blob([new Uint8Array(FILE_PREVIEW_TEXT_MAX_BYTES + 1)]),
  );
  render(<FilePreview name="notes.html" layout="message" onDownload={read} />);
  fireEvent.click(screen.getByRole("button", { name: "Preview notes.html" }));
  expect((await screen.findByRole("alert")).textContent).toContain("too large");
  expect(screen.queryByTitle("HTML preview")).toBeNull();
  expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
});

it("opens the protected photo from the inline preview without reloading it", async () => {
  global.IntersectionObserver =
    undefined as unknown as typeof IntersectionObserver;
  const download = jest.fn(async () => png);
  render(
    <FilePreview
      language="en"
      layout="inline"
      name="inside.png"
      imageAlt="A forest"
      mimeType="image/png"
      onDownload={download}
    />,
  );
  const button = screen.getByRole("button", { name: "Preview inside.png" });
  const photo = await screen.findByAltText("A forest");
  expect(button.contains(photo)).toBe(true);
  expect(photo.getAttribute("src")).toBe("blob:fixture");
  expect(download).toHaveBeenCalledTimes(1);
  fireEvent.click(button);
  expect(await screen.findByRole("dialog")).toBeTruthy();
});
