import {
  estimateImageWork,
  ImageWorkProviderRejected,
  sendImageWork,
  type IImageWorkRequest,
} from "./image-work";
import { ProviderOutcomeUnknown, ProviderRejected } from "./work-request";

const direct: IImageWorkRequest = {
  capability: "image",
  provider: "openai",
  model: "gpt-image-2.5-flare-2026-09-08",
  messages: [{ role: "user", content: "Draw a bright circle." }],
  maxOutputTokens: 16_384,
  inputUsdPerMillion: "8",
  outputUsdPerMillion: "30",
};
const router: IImageWorkRequest = {
  ...direct,
  provider: "openrouter",
  model: "openai/gpt-image-2.5-flare",
  outputUsdPerMillion: "40",
};

function imageHeader(width = 1024, height = 1024) {
  const png = Buffer.alloc(33);
  Buffer.from("89504e470d0a1a0a0000000d49484452", "hex").copy(png);
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  return png;
}

it("meters direct image usage at the pinned rates with a bounded generation request", async () => {
  const bytes = imageHeader();
  const network = jest.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      {
        data: [{ b64_json: bytes.toString("base64") }],
        usage: {
          input_tokens: 100,
          input_tokens_details: { text_tokens: 100, image_tokens: 0 },
          output_tokens: 200,
        },
      },
      { headers: { "x-request-id": "req_image" } },
    ),
  );
  const response = await sendImageWork(
    direct,
    "test-secret",
    "client-request",
    network,
  );
  expect(response).toEqual({
    bytes,
    result: {
      providerRequestId: "req_image",
      text: "",
      usage: {
        inputTokens: 100,
        outputTokens: 200,
        usd: "0.0065",
        basis: "rate-card",
      },
    },
  });
  expect(network).toHaveBeenCalledTimes(1);
  const [url, init] = network.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/images/generations");
  expect(init?.redirect).toBe("error");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    n: 1,

    stream: false,
    output_format: "png",
  });
  const body = JSON.parse(String(init?.body));
  expect(body).not.toHaveProperty("size");
  expect(body).not.toHaveProperty("quality");
  expect(body).not.toHaveProperty("aspect_ratio");
  expect(estimateImageWork(direct).usd.gt(response.result.usage.usd)).toBe(
    true,
  );
});

it.each([
  ["openai", "gpt-image-2.5-sunburst-2026-09-08"],
  ["openai", "gpt-image-2.6-sunburst"],
  ["openrouter", "openai/gpt-image-2.6-sunburst"],
] as const)(
  "sends the selected %s model %s for image editing",
  async (provider, model) => {
    const bytes = imageHeader(2880, 2880);
    const network = jest
      .fn<Promise<Response>, Parameters<typeof fetch>>()
      .mockResolvedValue(
        Response.json({
          id: "image-edited",
          data: [{ b64_json: bytes.toString("base64") }],
          usage:
            provider === "openai"
              ? {
                  input_tokens: 150,
                  input_tokens_details: { text_tokens: 100, image_tokens: 50 },
                  output_tokens: 200,
                }
              : { prompt_tokens: 150, completion_tokens: 200, cost: 0.0069 },
        }),
      );
    const response = await sendImageWork(
      {
        ...direct,
        provider,
        model,
        imageOptions: { size: "2880x2880", quality: "high" },
        sourceImages: [{ bytes: imageHeader(), mimeType: "image/png" }],
      },
      "test-secret",
      "image-edit",
      network,
    );
    expect(response.bytes).toEqual(bytes);
    expect(response.result.usage.usd).toBe("0.0069");
    expect(network).toHaveBeenCalledTimes(1);
    const [url, init] = network.mock.calls[0];
    if (provider === "openai") {
      expect(url).toBe("https://api.openai.com/v1/images/edits");
      const form = init?.body as FormData;
      expect(form.get("model")).toBe(model);
      expect(form.get("size")).toBe("2880x2880");
      expect(form.get("quality")).toBe("high");
    } else {
      expect(url).toBe("https://openrouter.ai/api/v1/images");
      expect(JSON.parse(String(init?.body))).toMatchObject({
        model,
        size: "2880x2880",
        quality: "high",
        provider: { only: ["openai"], allow_fallbacks: false },
        input_references: [expect.objectContaining({ type: "image_url" })],
      });
    }
  },
);

it("preserves OpenRouter usage even when a returned URL cannot become an artifact", async () => {
  const network = jest.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      {
        data: [{ url: "https://provider.example/result.png" }],
        usage: { prompt_tokens: 10, completion_tokens: 20, cost: 0.002 },
      },
      { headers: { "x-generation-id": "gen-image" } },
    ),
  );
  const response = await sendImageWork(
    router,
    "test-secret",
    "client-request",
    network,
  );
  expect(response.bytes).toBeUndefined();
  expect(response.result.usage).toEqual({
    inputTokens: 10,
    outputTokens: 20,
    usd: "0.002",
    basis: "provider",
  });
  expect(network).toHaveBeenCalledTimes(1);
  const [url, init] = network.mock.calls[0];
  expect(url).toBe("https://openrouter.ai/api/v1/images");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    response_format: "b64_json",
    provider: { only: ["openai"], allow_fallbacks: false },
  });
});

it("sends source bytes to OpenAI image edits and reserves for the image input", async () => {
  const source = new Uint8Array([0xff, 0xd8, 0xff]);
  const request = {
    ...direct,
    sourceImages: [{ bytes: source, mimeType: "image/jpeg" as const }],
  };
  const network = jest.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      {
        data: [{ b64_json: imageHeader().toString("base64") }],
        usage: {
          input_tokens: 150,
          input_tokens_details: { text_tokens: 100, image_tokens: 50 },
          output_tokens: 200,
        },
      },
      { headers: { "x-request-id": "req_edit" } },
    ),
  );
  const response = await sendImageWork(
    request,
    "test-secret",
    "client-request",
    network,
  );
  const [url, init] = network.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/images/edits");
  expect(new Headers(init?.headers).get("content-type")).toBeNull();
  const form = init?.body as FormData;
  expect(form.get("model")).toBe(direct.model);
  expect(form.has("quality")).toBe(false);
  expect(form.has("size")).toBe(false);
  expect(form.get("n")).toBe("1");
  const input = form.get("image[]") as Blob;
  expect(input.type).toBe("image/jpeg");
  expect(new Uint8Array(await input.arrayBuffer())).toEqual(source);
  expect(estimateImageWork(request).input).toBeGreaterThan(
    estimateImageWork(direct).input,
  );
  expect(response.result.usage.usd).toBe("0.0069");
});

it("refuses an unpriced request before sending and never repeats a request with unknown usage", async () => {
  const network = jest.fn<typeof fetch>();
  await expect(
    sendImageWork(
      { ...router, outputUsdPerMillion: "1" },
      "test-secret",
      "client-request",
      network,
    ),
  ).rejects.toThrow("ceilings are too low");
  await expect(
    sendImageWork(
      { ...router, model: "other-model" },
      "test-secret",
      "client-request",
      network,
    ),
  ).rejects.toThrow("does not support metered image work");
  expect(network).not.toHaveBeenCalled();

  network.mockResolvedValueOnce(
    Response.json(
      { data: [{ b64_json: imageHeader().toString("base64") }] },
      { headers: { "x-generation-id": "gen-unknown" } },
    ),
  );
  await expect(
    sendImageWork(router, "test-secret", "client-request", network),
  ).rejects.toMatchObject({
    requestId: "gen-unknown",
    constructor: ProviderOutcomeUnknown,
  });
  expect(network).toHaveBeenCalledTimes(1);

  network.mockResolvedValueOnce(new Response(null, { status: 429 }));
  await expect(
    sendImageWork(router, "test-secret", "client-request", network),
  ).rejects.toBeInstanceOf(ProviderRejected);
  expect(network).toHaveBeenCalledTimes(2);
});

function imageResponse(bytes: Buffer) {
  return Response.json(
    {
      data: [{ b64_json: bytes.toString("base64") }],
      usage: {
        input_tokens: 10,
        input_tokens_details: { text_tokens: 10, image_tokens: 0 },
        output_tokens: 25_000,
      },
    },
    { headers: { "x-request-id": "req_size" } },
  );
}

it("sends the exact requested dimensions and reports the provider's option rejection", async () => {
  const request = {
    ...direct,
    imageOptions: { size: "4096x4096", quality: "max" },
  };
  const network = jest.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      {
        error: {
          code: "invalid_value",
          param: "size",
          message: "Invalid size",
        },
      },
      { status: 400, headers: { "x-request-id": "req_size" } },
    ),
  );
  await expect(
    sendImageWork(request, "secret", "call", network),
  ).rejects.toMatchObject({
    constructor: ImageWorkProviderRejected,
    parameter: "size",
    status: 400,
    code: "invalid_value",
    requestId: "req_size",
  });
  const [, init] = network.mock.calls[0];
  expect(JSON.parse(String(init?.body))).toMatchObject({
    size: "4096x4096",
    quality: "max",
  });
  expect(network).toHaveBeenCalledTimes(1);
});

it("preserves actual billed usage and withholds a PNG of a different explicit size", async () => {
  const request = { ...direct, imageOptions: { size: "4096x4096" } };
  const network = jest
    .fn<typeof fetch>()
    .mockResolvedValue(imageResponse(imageHeader(2048, 2048)));
  const response = await sendImageWork(request, "secret", "call", network);
  expect(response.bytes).toBeUndefined();
  expect(response.outputMismatch).toEqual({
    parameter: "size",
    requested: "4096x4096",
    actualSize: "2048x2048",
  });
  expect(response.result.usage.usd).toBe("0.75005");
  expect(network).toHaveBeenCalledTimes(1);
});

it("sends ratio-only direct inputs in the prompt without inventing dimensions; accepts a provider-selected PNG", async () => {
  const bytes = imageHeader(1536, 864);
  const network = jest
    .fn<typeof fetch>()
    .mockResolvedValue(imageResponse(bytes));
  const result = await sendImageWork(
    { ...direct, imageOptions: { aspectRatio: "16:9" } },
    "secret",
    "call",
    network,
  );
  const [, init] = network.mock.calls[0];
  const body = JSON.parse(String(init?.body));
  expect(body).not.toHaveProperty("size");
  expect(body).not.toHaveProperty("aspect_ratio");
  expect(body.prompt).toContain("16:9");
  expect(result.bytes).toEqual(bytes);
});

it("sends explicit size and quality when editing, and returns a real portrait PNG unchanged", async () => {
  const sharp = (await import("sharp")).default;
  const bytes = await sharp({
    create: { width: 832, height: 1280, channels: 4, background: "#ace" },
  })
    .png()
    .toBuffer();
  const network = jest
    .fn<typeof fetch>()
    .mockResolvedValue(imageResponse(bytes));
  const request = {
    ...direct,
    imageOptions: { size: "832x1280", quality: "xhigh" },
    sourceImages: [{ mimeType: "image/png" as const, bytes }],
  };
  const result = await sendImageWork(request, "secret", "call", network);
  const [, init] = network.mock.calls[0];
  const form = init?.body as FormData;
  expect(form.get("size")).toBe("832x1280");
  expect(form.get("quality")).toBe("xhigh");
  expect(result.bytes).toEqual(bytes);
});

it("uses native OpenRouter controls and passes reference inputs on its Images endpoint", async () => {
  const bytes = imageHeader(3840, 2160);
  const network = jest.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      {
        data: [{ b64_json: bytes.toString("base64") }],
        usage: { prompt_tokens: 2, completion_tokens: 3, cost: 0.01 },
      },
      { headers: { "x-generation-id": "gen_router" } },
    ),
  );
  const request = {
    ...router,
    imageOptions: { size: "3840x2160", aspectRatio: "16:9", quality: "high" },
    sourceImages: [{ mimeType: "image/png" as const, bytes }],
  };
  const result = await sendImageWork(request, "secret", "call", network);
  const [, init] = network.mock.calls[0];
  expect(JSON.parse(String(init?.body))).toMatchObject({
    size: "3840x2160",
    quality: "high",
    aspect_ratio: "16:9",
    input_references: [
      {
        type: "image_url",
        image_url: { url: "data:image/png;base64," + bytes.toString("base64") },
      },
    ],
  });
  expect(result.bytes).toEqual(bytes);
});

it("sends long prompts and evidence intact and reports the provider's limit", async () => {
  const request = {
    ...direct,
    messages: [{ role: "user" as const, content: "Я".repeat(36_000) }],
    toolEvidence: "📸",
  };
  const network = jest.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      {
        error: {
          code: "string_above_max_length",
          param: "prompt",
          message: "Input is too long",
        },
      },
      { status: 400 },
    ),
  );
  await expect(
    sendImageWork(request, "secret", "call", network),
  ).rejects.toMatchObject({
    constructor: ImageWorkProviderRejected,
    status: 400,
    parameter: "prompt",
  });
  const [, init] = network.mock.calls[0];
  const body = JSON.parse(String(init?.body));
  expect(body.prompt).toContain(request.messages[0].content);
  expect(body.prompt).toContain(request.toolEvidence);
});

it("reads image envelopes beyond the previous eight MiB buffer", async () => {
  const sharp = (await import("sharp")).default;
  const bytes = await sharp({
    create: { width: 1680, height: 1680, channels: 3, background: "#ace" },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  expect(bytes.byteLength).toBeGreaterThan(8 * 1024 * 1024);
  const network = jest
    .fn<typeof fetch>()
    .mockResolvedValue(imageResponse(bytes));
  const result = await sendImageWork(
    { ...direct, imageOptions: { size: "auto", quality: "auto" } },
    "secret",
    "call",
    network,
  );
  expect(Buffer.from(result.bytes!).equals(bytes)).toBe(true);
});

it.each([direct, router])(
  "checks ratio-only $provider results using the delivered pixels and the actual usage",
  async (request) => {
    function response(width: number, height: number) {
      const bytes = imageHeader(width, height);
      return request.provider === "openai"
        ? imageResponse(bytes)
        : Response.json(
            {
              data: [{ b64_json: bytes.toString("base64") }],
              usage: { prompt_tokens: 2, completion_tokens: 3, cost: 0.5 },
            },
            { headers: { "x-generation-id": "gen_router" } },
          );
    }
    const network = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(768, 1360))
      .mockResolvedValueOnce(response(1360, 768))
      .mockResolvedValueOnce(response(1672, 941))
      .mockResolvedValueOnce(response(1672, 942))
      .mockResolvedValueOnce(response(1024, 768));
    const options = { ...request, imageOptions: { aspectRatio: "16:9" } };
    const portrait = await sendImageWork(
      options,
      "secret",
      "portrait",
      network,
    );
    expect(portrait.bytes).toBeUndefined();
    expect(portrait.outputMismatch).toEqual({
      parameter: "aspect_ratio",
      requested: "16:9",
      actualSize: "768x1360",
    });
    expect(Number(portrait.result.usage.usd)).toBeGreaterThan(0);
    const rounded = await sendImageWork(options, "secret", "rounded", network);
    expect(rounded.bytes).toEqual(imageHeader(1360, 768));
    expect(rounded.outputMismatch).toBeUndefined();
    const halfPixel = await sendImageWork(options, "secret", "half", network);
    expect(halfPixel.bytes).toEqual(imageHeader(1672, 941));
    const outside = await sendImageWork(options, "secret", "outside", network);
    expect(outside.outputMismatch?.actualSize).toBe("1672x942");
    const landscape = await sendImageWork(
      options,
      "secret",
      "landscape",
      network,
    );
    expect(landscape.outputMismatch).toEqual({
      parameter: "aspect_ratio",
      requested: "16:9",
      actualSize: "1024x768",
    });
    expect(network).toHaveBeenCalledTimes(5);
  },
);
