import { Service as MediaService } from "./media";
import { ProviderRejected } from "@sps/shared-third-parties";
import { access } from "node:fs/promises";
import { fileTypeFromBuffer } from "file-type";
jest.mock("file-type", () => ({
  fileTypeFromBuffer: jest.fn(async () => undefined),
}));
it.each([
  { file: "/logo.svg", mimeType: "image/svg+xml" },
  { file: "/renamed.png", mimeType: "image/png" },
  { file: "/notes.txt", mimeType: "text/plain" },
])("rejects SVG before model or native rendering: $file", async (file) => {
  const generate = jest.fn();
  const run = jest.fn();
  const service = new MediaService({ provider: { generate } as any, run });
  jest
    .spyOn(service as any, "read")
    .mockResolvedValue(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    );
  await expect(service.analyze(file as any, "Context")).rejects.toThrow("SVG");
  expect(generate).not.toHaveBeenCalled();
  expect(run).not.toHaveBeenCalled();
});

it("preserves ordinary UTF-8 text without a visual analysis request", async () => {
  const generate = jest.fn();
  const service = new MediaService({ provider: { generate } as any });
  jest
    .spyOn(service as any, "read")
    .mockResolvedValue(Buffer.from("Original project notes"));
  await expect(
    service.analyze({ file: "/notes.txt" } as any, "Context"),
  ).resolves.toBe("Original project notes");
  expect(generate).not.toHaveBeenCalled();
});

it("keeps an upstream error body private and stops before fetch if the pinned credential was revoked", async () => {
  const key = "synthetic-agent-secret";
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json(
        { error: { message: "Authorization: Bearer " + key } },
        { status: 401 },
      ),
    );
  let revoked = false;
  const service = new MediaService({
    resolveModel: async () => ({
      provider: "openai",
      model: "gpt-4.1-mini",
      sendRequest: async (start) => {
        if (revoked) {
          throw new ProviderRejected("Pinned credential unavailable");
        }
        return start(key);
      },
    }),
  });
  try {
    await expect(service.synthesize("Fixture", "")).rejects.toThrow(
      /^OpenAI could not analyze the Knowledge material\.$/,
    );
    revoked = true;
    await expect(service.synthesize("Fixture", "")).rejects.toThrow(
      /^Conflict error\. The agent provider credential changed/,
    );
    expect(network).toHaveBeenCalledTimes(1);
  } finally {
    network.mockRestore();
  }
});

it("uses the same direct OpenAI key for material synthesis and timestamped audio", async () => {
  const environment = jest.replaceProperty(process, "env", {
    ...process.env,
    KNOWLEDGE_EMBEDDING_PROVIDER: "openai",
    OPEN_AI_API_KEY: "material-fixture-key",
  });
  const segments = [{ start: 0, end: 2, text: "Verified words" }];
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({
        choices: [
          { finish_reason: "stop", message: { content: "Material summary" } },
        ],
      }),
    )
    .mockResolvedValueOnce(Response.json({ text: "Verified words", segments }));
  try {
    const service = new MediaService();
    await expect(
      service.synthesize("Verified material", "Current notes"),
    ).resolves.toBe("Material summary");
    const audio = service as unknown as {
      transcribe(bytes: Buffer): Promise<unknown>;
    };
    await expect(
      audio.transcribe(Buffer.from("wav fixture")),
    ).resolves.toMatchObject({ segments });
    expect(network.mock.calls.map(([url]) => String(url))).toEqual([
      "https://api.openai.com/v1/chat/completions",
      "https://api.openai.com/v1/audio/transcriptions",
    ]);
    for (const [, options] of network.mock.calls) {
      expect(new Headers(options?.headers).get("authorization")).toBe(
        "Bearer material-fixture-key",
      );
    }
    expect(JSON.parse(String(network.mock.calls[0][1]?.body))).toMatchObject({
      model: "gpt-4.1",
      store: false,
    });
    const form = network.mock.calls[1][1]?.body as FormData;
    expect(form.get("model")).toBe("whisper-1");
    expect(form.get("response_format")).toBe("verbose_json");
    expect(form.get("timestamp_granularities[]")).toBe("segment");
  } finally {
    environment.restore();
    network.mockRestore();
  }
});

it("reads UTF-8 markup as text without invoking a renderer or model", async () => {
  const text = '<html><a href="https://example.org/">Example</a></html>';
  const generate = jest.fn();
  const run = jest.fn();
  const service = new MediaService({
    readFile: async () => Buffer.from(text),
    provider: { generate } as any,
    run,
  });
  await expect(
    service.analyze({ file: "/notes.html" } as any, ""),
  ).resolves.toBe(text);
  expect(run).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
});

it("rejects an unlisted detected container before starting a native tool", async () => {
  jest
    .mocked(fileTypeFromBuffer)
    .mockResolvedValueOnce({ mime: "image/x-icon", ext: "ico" });
  const run = jest.fn();
  const service = new MediaService({
    readFile: async () => Buffer.from("fixture"),
    run,
  });
  await expect(
    service.analyze({ file: "/image.jpg" } as any, ""),
  ).rejects.toThrow("Unsupported Knowledge file format");
  expect(run).not.toHaveBeenCalled();
});

it.each(["false", "invalid"])(
  "keeps text readable and disables native processing for %s",
  async (setting) => {
    const previous = process.env.KNOWLEDGE_NATIVE_MEDIA_ENABLED;
    process.env.KNOWLEDGE_NATIVE_MEDIA_ENABLED = setting;
    try {
      const run = jest.fn();
      const generate = jest.fn();
      const service = new MediaService({
        readFile: async () => Buffer.from("project notes"),
        provider: { generate } as any,
        run,
      });
      jest
        .mocked(fileTypeFromBuffer)
        .mockResolvedValueOnce({ mime: "application/pdf", ext: "pdf" });
      await expect(
        service.analyze({ file: "/report.pdf" } as any, ""),
      ).rejects.toThrow("Native Knowledge media processing is disabled");
      await expect(
        service.analyze({ file: "/notes.txt" } as any, ""),
      ).resolves.toBe("project notes");
      expect(run).not.toHaveBeenCalled();
      expect(generate).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete process.env.KNOWLEDGE_NATIVE_MEDIA_ENABLED;
      } else {
        process.env.KNOWLEDGE_NATIVE_MEDIA_ENABLED = previous;
      }
    }
  },
);

it("spreads the frame budget over a long video and caps the decoder output", async () => {
  jest
    .mocked(fileTypeFromBuffer)
    .mockResolvedValueOnce({ mime: "video/mp4", ext: "mp4" });
  const run = jest
    .fn()
    .mockResolvedValueOnce({
      stdout: JSON.stringify({
        format: { duration: "3600" },
        streams: [{ codec_type: "video" }],
      }),
    })
    .mockResolvedValueOnce({ stdout: "" });
  const service = new MediaService({
    readFile: async () => Buffer.from("fixture"),
    run,
  });
  await service.analyze({ file: "/clip.mp4" } as any, "");
  const [program, args] = run.mock.calls[1];
  expect(program).toBe("ffmpeg");
  expect(args[args.indexOf("-vf") + 1]).toContain("fps=1/30:");
  expect(args[args.indexOf("-frames:v") + 1]).toBe("120");
  expect(args[args.indexOf("-t") + 1]).toBe("3600");
});

it("limits a decoder to the selected input format and omits API environment and file details on failure", async () => {
  jest
    .mocked(fileTypeFromBuffer)
    .mockResolvedValueOnce({ mime: "image/png", ext: "png" });
  const run = jest
    .fn()
    .mockRejectedValue(new Error("fixture document metadata"));
  const service = new MediaService({
    readFile: async () => Buffer.from("fixture"),
    run,
  });
  await expect(
    service.analyze({ file: "/client name.png" } as any, ""),
  ).rejects.toThrow(/^Knowledge media processing failed \(ffmpeg\)\.$/);
  const [program, args, options] = run.mock.calls[0];
  expect(program).toBe("ffmpeg");
  expect(args[args.indexOf("-protocol_whitelist") + 1]).toBe("file");
  expect(args[args.indexOf("-format_whitelist") + 1]).toBe("png_pipe");
  expect(args[args.indexOf("-f") + 1]).toBe("png_pipe");
  expect(options.env).toEqual({
    NODE_ENV: process.env.NODE_ENV,
    HOME: options.cwd,
    TMPDIR: options.cwd,
    PATH: process.env.PATH,
    LC_ALL: "C",
  });
  expect(options.shell).toBe(false);
  expect(args).not.toContain("/client name.png");
  await expect(access(options.cwd)).rejects.toMatchObject({ code: "ENOENT" });
});
