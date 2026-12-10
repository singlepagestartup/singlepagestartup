import { OPEN_AI_STAGE_DECISION_MODEL } from "@sps/shared-utils";
import { z } from "zod";
import type { IWorkRequest } from "../open-router/work-request";

export interface IWorkDecision {
  name: string;
  instructions: string;
  choices: { value: string; description: string; result: string }[];
}

export function workDecisionBody(request: IWorkRequest) {
  if (
    request.provider !== "openai" ||
    request.model !== OPEN_AI_STAGE_DECISION_MODEL ||
    request.capability !== "decision"
  ) {
    return undefined;
  }
  if (!request.decision) {
    throw new Error(
      "Validation error. A Decisions request requires a question and its choices",
    );
  }
  const { name, instructions, choices } = request.decision;
  return {
    model: request.model,
    input: request.messages,
    questions: [
      {
        type: "choice" as const,
        name,
        instructions,
        choices: choices.map(({ value, description }) => ({
          value,
          description,
        })),
      },
    ],
  };
}

const tokens = z.number().int().nonnegative();
const probability = z.number().min(0).max(1);
const result = z.object({
  model: z.literal(OPEN_AI_STAGE_DECISION_MODEL),
  answers: z
    .array(
      z.discriminatedUnion("type", [
        z.object({
          type: z.literal("choice"),
          name: z.string(),
          choice: z.string(),
          probabilities: z.array(z.object({ value: z.string(), probability })),
          confidence: probability,
        }),
        z.object({ type: z.literal("refusal"), name: z.string() }),
      ]),
    )
    .length(1),
  usage: z.object({
    input_tokens: tokens,
    input_tokens_details: z.object({
      cached_tokens: tokens,
      cache_write_tokens: tokens,
    }),
    output_tokens: tokens,
  }),
});

export type TWorkDecisionAnswer = z.infer<typeof result>["answers"][number];

export function readWorkDecision(
  payload: unknown,
  question: IWorkDecision,
  requestId?: string,
) {
  const parsed = result.safeParse(payload);
  if (!parsed.success || !requestId) {
    return undefined;
  }
  const {
    answers: [answer],
    usage,
  } = parsed.data;
  if (answer.name !== question.name) {
    return undefined;
  }
  let text = "";
  if (answer.type === "choice") {
    const choice = question.choices.find(
      ({ value }) => value === answer.choice,
    );
    if (!choice) {
      return undefined;
    }
    text = choice.result;
  }
  return {
    answer,
    completion: {
      id: requestId,
      choices: [{ message: { content: text } }],
      usage: {
        prompt_tokens: usage.input_tokens,
        completion_tokens: usage.output_tokens,
        prompt_tokens_details: usage.input_tokens_details,
      },
    },
  };
}
