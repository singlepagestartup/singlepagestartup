import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

// Preloaded only by the local scenario, in both the API and fixture processes.
export const credential = "offline-youtube-cover";
assert(process.env.SPS_COVER_SCENARIO === "1");
assert(["localhost", "127.0.0.1"].includes(process.env.DATABASE_HOST ?? ""));
assert.equal(process.env.OPEN_AI_API_KEY, credential);
assert.equal(process.env.ALLOWED_BILLING_SERVICE_PROVIDERS, "dummy");

const original = globalThis.fetch;
const knowledge = "семьям, которые выбирают первое жильё";
const concepts = [
  "Для семей, которые выбирают первое жильё в Петербурге, предлагаю три варианта.",
  "1. Семейный двор. Риелтор в пиджаке на фоне зелёного двора, надпись над домами. Зритель сразу представляет жизнь в новом квартале.",
  "2. Вид на Неву. Риелтор слева, новый дом и река позади, крупная надпись справа. Открытый взгляд помогает вызвать доверие.",
  "3. Ключи от квартиры. Риелтор передаёт ключи на фоне панорамных окон. Текст слева. Это момент, которого ждёт семья.",
  "Какой вариант выбираете?",
].join("\n");
function reply(body: string) {
  if (body.includes("Choose the optional image generation parameters"))
    return JSON.stringify({ aspectRatio: "16:9" });
  if (body.includes("согласовываю"))
    return "Обложка готова. Оплатите заказ, чтобы получить оригинал.";
  if (body.includes("доброжелательный риелтор")) {
    assert(
      body.includes(knowledge),
      "Customer knowledge is absent from the model input",
    );
    return concepts;
  }
  if (body.includes("НОВОСТРОЙКИ СПБ"))
    return "Какой персонаж нужен на обложке?";
  if (body.includes("жирный гротеск"))
    return "Какой точный текст разместить на обложке?";
  if (body.includes("Покупка квартиры"))
    return "Какой шрифт использовать для надписи?";
  return "Какой сюжет из ролика показать на обложке?";
}

function decide(name: string, choices: string[], body: string) {
  if (name === "work_skill")
    return choices.find((v) => v.startsWith("skill:")) ?? "none";
  if (name === "tool") return "knowledge-search";
  if (name === "route" && choices.includes("answer")) return "answer";
  if (
    choices.includes("complete") &&
    /"paid"\s*:\s*true/.test(body.replaceAll("\\", ""))
  )
    return "complete";
  if (choices.includes("stay")) return "stay";
  if (body.includes("согласовываю")) return "advance_reply";
  if (body.includes("перенесите риелтора")) return "stay_result";
  if (body.includes("Выбираю вариант")) return "advance_result";
  if (
    /Покупка квартиры|жирный гротеск|НОВОСТРОЙКИ СПБ|доброжелательный риелтор/.test(
      body,
    )
  )
    return "advance_reply";
  return choices.includes("stay_reply") ? "stay_reply" : "stay";
}

export async function picture(revision: boolean) {
  const file = revision ? process.env.COVER_REVISION : process.env.COVER_DRAFT;
  if (file) return readFile(file);
  return sharp({
    create: {
      width: 1280,
      height: 720,
      channels: 3,
      background: revision ? "#ddaa44" : "#112266",
    },
  })
    .png()
    .toBuffer();
}
async function provider(path: string, init?: RequestInit) {
  assert(
    new Headers(init?.headers).get("authorization") === "Bearer " + credential,
    "Only the scenario credential can be used",
  );
  const headers = { "x-request-id": randomUUID() };
  const json = (data: unknown) => Response.json(data, { headers });
  const body = String(init?.body);
  console.info("[cover]", path);
  if (path.endsWith("/responses/input_tokens"))
    return json({ object: "response.input_tokens", input_tokens: 80 });
  if (path.endsWith("/embeddings")) {
    const { input, model, dimensions } = JSON.parse(body);
    return json({
      model,
      data: input.map((_: unknown, index: number) => ({
        index,
        embedding: Array<number>(dimensions).fill(0.01),
      })),
      usage: { prompt_tokens: input.length, total_tokens: input.length },
    });
  }
  if (path.endsWith("/decisions")) {
    const { model, questions } = JSON.parse(body);
    const { name, choices } = questions[0];
    const values = choices.map(({ value }: { value: string }) => value);
    const choice = decide(name, values, body);
    console.info("[cover]", name, choice, values);
    assert(values.includes(choice), "Unexpected stage transition");
    return json({
      model,
      answers: [
        {
          type: "choice",
          name,
          choice,
          confidence: 1,
          probabilities: values.map((value: string) => ({
            value,
            probability: value === choice ? 1 : 0,
          })),
        },
      ],
      usage: {
        input_tokens: 10,
        input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
        output_tokens: 0,
      },
    });
  }
  if (path.endsWith("/chat/completions") || path.endsWith("/responses")) {
    const text = reply(body);
    return path.endsWith("/responses")
      ? json({
          id: randomUUID(),
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "output_text", text }],
            },
          ],
          usage: { input_tokens: 2, output_tokens: 2 },
        })
      : json({
          id: randomUUID(),
          choices: [{ message: { content: text } }],
          usage: { prompt_tokens: 2, completion_tokens: 2 },
        });
  }
  const editing = path.endsWith("/images/edits");
  assert(
    editing || path.endsWith("/images/generations"),
    "Unexpected provider operation",
  );
  const form = init?.body as FormData;
  const prompt = editing ? String(form.get("prompt")) : JSON.parse(body).prompt;
  assert(
    prompt.includes("НОВОСТРОЙКИ СПБ") &&
      prompt.includes("жирный гротеск") &&
      prompt.includes("риелтор"),
    "Incomplete image brief",
  );
  assert.equal(prompt.includes("перенесите риелтора"), editing);
  if (editing) {
    const previous = form.getAll("image[]").at(-1) as File;
    assert(
      Buffer.from(await previous.arrayBuffer()).equals(await picture(false)),
      "Revision did not receive the draft",
    );
  }
  return json({
    data: [{ b64_json: (await picture(editing)).toString("base64") }],
    usage: {
      input_tokens: 15,
      input_tokens_details: { text_tokens: 10, image_tokens: 5 },
      output_tokens: 100,
    },
  });
}
globalThis.fetch = Object.assign(
  async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "api.openai.com") {
      try {
        return await provider(url.pathname, init);
      } catch (error) {
        console.error("[cover] provider failure", error);
        throw error;
      }
    }
    assert(
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
      "External network disabled for browser fixture",
    );
    return original(input, init);
  },
  { preconnect: original.preconnect },
);
