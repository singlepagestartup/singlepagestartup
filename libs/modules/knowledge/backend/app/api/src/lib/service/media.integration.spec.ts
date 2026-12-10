import { execFile, type ExecFileOptions } from "node:child_process";
import { promisify } from "node:util";
import {
  mkdtemp,
  mkdir,
  copyFile,
  writeFile,
  rm,
  access,
  readFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { Service as MediaService } from "./media";
function pdfFixture() {
  const text = "BT /F1 12 Tf 20 100 Td (Knowledge parser fixture) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + text.length + " >>\nstream\n" + text + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [i, obj] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  }
  const xref = Buffer.byteLength(pdf);
  pdf += "xref\n0 6\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1))
    pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return Buffer.from(pdf);
}
it.each(["png", "pdf"])(
  "processes a real supported %s fixture with native tools and a fake model provider",
  async (format) => {
    const bytes =
      format === "png"
        ? await sharp({
            create: { width: 8, height: 8, channels: 3, background: "white" },
          })
            .png()
            .toBuffer()
        : pdfFixture();
    const generate = jest.fn(async () => ({
      text: "Fixture visual description",
      finishReason: "stop",
    }));
    const directory = await mkdtemp(
      path.join(tmpdir(), "sps-knowledge-fonts-"),
    );
    const fonts = path.join(directory, "fonts");
    const cache = path.join(directory, "cache");
    await mkdir(fonts);
    await mkdir(cache);
    for (const font of [
      "/System/Library/Fonts/Supplemental/Arial.ttf",
      "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]) {
      try {
        await access(font);
        await copyFile(font, path.join(fonts, "fixture.ttf"));
        break;
      } catch {
        /* Try the other platform's font. */
      }
    }
    const config = path.join(directory, "fonts.conf");
    await writeFile(
      config,
      "<fontconfig><dir>" +
        fonts +
        "</dir><cachedir>" +
        cache +
        "</cachedir></fontconfig>",
    );
    const native = promisify(execFile);
    const service = new MediaService({
      provider: { generate } as any,
      readFile: async () => bytes,
      run: ((command: string, args: string[], options: ExecFileOptions) =>
        native(command, args, {
          ...options,
          env: {
            ...options.env,
            FONTCONFIG_FILE: config,
            FONTCONFIG_PATH: directory,
          },
        })) as any,
    });
    try {
      await expect(
        service.analyze(
          {
            file: "/fixture." + format,
            extension: format,
            mimeType: format === "pdf" ? "application/pdf" : "image/png",
          } as any,
          "Fixture notes",
        ),
      ).resolves.toContain("Fixture visual description");
      expect(generate).toHaveBeenCalledTimes(1);
      const payload = (generate.mock.calls[0] as any)[0].context[0].content[1]
        .image_url.url;
      expect(payload).toMatch(/^data:image\/jpeg;base64,/);
      const image = await sharp(
        Buffer.from(payload.split(",")[1], "base64"),
      ).metadata();
      expect(Math.max(image.width!, image.height!)).toBeLessThanOrEqual(2048);
      expect(JSON.stringify(generate.mock.calls)).not.toContain(
        "image/svg+xml",
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
  60000,
);

it.each(["openai", "openrouter"] as const)(
  "uses the %s agent key for each image, speech segment and summary of a local MP4",
  async (provider) => {
    const directory = await mkdtemp(
      path.join(tmpdir(), "sps-knowledge-video-"),
    );
    const fixture = path.join(directory, "clip.mp4");
    const key = provider + "-fixture-agent-key";
    const environment = jest.replaceProperty(process, "env", {
      ...process.env,
      OPEN_AI_API_KEY: "fixture-system-key",
      OPEN_ROUTER_API_KEY: "fixture-system-router-key",
      OPENAI_BASE_URL: "https://other.invalid",
      OPENAI_CUSTOM_HEADERS: "X-Installation-Key: fixture-system-key",
    });
    const network = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, options) => {
        if (String(url).endsWith("/audio/transcriptions")) {
          return Response.json({
            text: "Test speech",
            segments: [{ text: "Test speech", start: 0, end: 1 }],
          });
        }
        const body = JSON.parse(String(options?.body));
        const content = Array.isArray(body.messages[0].content)
          ? "Test frame"
          : "Test summary";
        return Response.json({
          choices: [{ finish_reason: "stop", message: { content } }],
        });
      });
    try {
      await promisify(execFile)("ffmpeg", [
        "-v",
        "error",
        "-nostdin",
        "-f",
        "lavfi",
        "-i",
        "color=size=32x24:rate=2:duration=2",
        "-f",
        "lavfi",
        "-i",
        "sine=duration=2",
        "-c:v",
        "mpeg4",
        "-c:a",
        "aac",
        "-shortest",
        fixture,
      ]);
      const prefix = provider === "openrouter" ? "openai/" : "";
      const models = {
        transcription: prefix + "whisper-1",
        vision: prefix + "gpt-4.1-mini",
        compression: prefix + "gpt-4.1",
      };
      const service = new MediaService({
        readFile: () => readFile(fixture),
        resolveModel: async (capability) => ({
          provider,
          model: models[capability],
          sendRequest: (start) => start(key),
        }),
      });
      const timeline = await service.analyze({ file: "/clip.mp4" } as any, "");
      expect(timeline).toContain("Test frame");
      expect(timeline).toContain("Test speech");
      await expect(service.synthesize(timeline, "")).resolves.toBe(
        "Test summary",
      );
      const seenModels: string[] = [];
      for (const [url, options] of network.mock.calls) {
        const base =
          provider === "openrouter"
            ? "https://openrouter.ai/api/v1"
            : "https://api.openai.com/v1";
        const headers = new Headers(options?.headers);
        expect(headers.get("authorization")).toBe("Bearer " + key);
        expect(headers.has("X-Installation-Key")).toBe(false);
        expect(options?.redirect).toBe("error");
        if (url === base + "/audio/transcriptions") {
          if (provider === "openai") {
            const form = options?.body as FormData;
            expect(form.get("response_format")).toBe("verbose_json");
            expect(form.get("timestamp_granularities[]")).toBe("segment");
            seenModels.push(String(form.get("model")));
          } else {
            const body = JSON.parse(String(options?.body));
            expect(body).toMatchObject({
              input_audio: { format: "wav" },
              timestamp_granularities: ["segment"],
            });
            seenModels.push(body.model);
          }
        } else {
          expect(url).toBe(base + "/chat/completions");
          seenModels.push(JSON.parse(String(options?.body)).model);
        }
      }
      expect(new Set(seenModels)).toEqual(new Set(Object.values(models)));
      network.mockClear();
      const unavailable = new MediaService({
        readFile: () => readFile(fixture),
        resolveModel: async (capability) => {
          if (capability === "transcription") {
            throw new Error(
              "Validation error. No agent transcription model with segment timestamps",
            );
          }
          return {
            provider,
            model: models[capability],
            sendRequest: (start) => start(key),
          };
        },
      });
      await expect(
        unavailable.analyze({ file: "/clip.mp4" } as any, ""),
      ).rejects.toThrow("No agent transcription model");
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
      environment.restore();
      await rm(directory, { recursive: true, force: true });
    }
  },
  60000,
);
