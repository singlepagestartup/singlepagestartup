"use client";
import { memo } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@sps/shared-ui-shadcn";
import {
  CHAT_COMPACTION_THRESHOLD,
  providerModelDisplayName,
} from "@sps/shared-utils";
import type { IChatMessage } from "@sps/social/models/message/sdk/model";
import type { IChatModelControls } from "../types";
import {
  useThreadMessages,
  type IThreadMessagesScope,
} from "../hooks/use-thread-messages";

interface IProps extends IThreadMessagesScope {
  language: string;
  models?: IChatModelControls;
}

function lastUsage(messages: IChatMessage[]) {
  return {
    usage: messages.findLast((message) => message.agentContext)?.agentContext,
  };
}

export const ContextMeter = memo(function ContextMeter({
  language,
  models,
  ...scope
}: IProps) {
  const ru = language === "ru";
  const label = ru ? "Контекст" : "Context";
  const usage = useThreadMessages(scope, false, { select: lastUsage }).data
    ?.usage;
  const options = models?.modelGroups.find(
    (group) => group.id === "text",
  )?.models;
  const selection = models?.fixedModelId ?? models?.selectedModelId;
  const selected =
    selection === "auto"
      ? options?.[0]
      : options?.find((model) => model.id === selection);
  const model = usage?.model ?? selected?.id ?? models?.fixedModelId;
  const spec = options?.find((item) => item.id === model);
  const windowSize = spec?.contextLength || usage?.window;
  const inputLimit = spec?.maxInputTokens ?? usage?.inputLimit;
  const used = usage ? usage.inputTokens + usage.outputTokens : 0;
  const ratio = usage && windowSize ? used / windowSize : undefined;
  const locale = ru ? "ru-RU" : "en-US";
  const format = (count: number) => count.toLocaleString(locale);
  const percent =
    ratio === undefined
      ? "—"
      : ratio > 0 && ratio < 0.001
        ? ru
          ? "< 0,1%"
          : "< 0.1%"
        : ratio.toLocaleString(locale, {
            style: "percent",
            maximumFractionDigits: 1,
          });
  const changed = usage && selected && selected.id !== usage.model;
  const near =
    usage &&
    inputLimit &&
    usage.inputTokens >= inputLimit * CHAT_COMPACTION_THRESHOLD;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={label + " " + percent}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-4 -rotate-90"
            fill="none"
            strokeWidth="2.5"
          >
            <circle
              cx="10"
              cy="10"
              r="8"
              stroke="currentColor"
              className="opacity-20"
            />
            {ratio !== undefined && (
              <circle
                cx="10"
                cy="10"
                r="8"
                stroke="currentColor"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray={Math.min(100, ratio * 100) + " 100"}
                className={near ? "text-destructive" : "text-foreground"}
              />
            )}
          </svg>
          <span>{label}</span>
          <span
            className="tabular-nums"
            role={ratio === undefined ? undefined : "meter"}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={windowSize}
            aria-valuenow={used}
            aria-valuetext={percent}
          >
            {percent}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-72 max-w-[90vw] space-y-3 text-sm"
      >
        <div>
          <div className="font-semibold">
            {usage ? (ru ? "Последний ответ" : "Last reply") : label}
          </div>
          {model && (
            <div className="text-xs text-muted-foreground">
              {providerModelDisplayName(model)}
            </div>
          )}
        </div>
        {usage && windowSize ? (
          <>
            <p className="font-medium tabular-nums">
              {format(used)} {ru ? "из" : "of"} {format(windowSize)}{" "}
              {ru ? "токенов" : "tokens"}
            </p>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-xs tabular-nums">
              <dt>{ru ? "Вход" : "Input"}</dt>
              <dd className="text-right">{format(usage.inputTokens)}</dd>
              <dt>{ru ? "Ответ" : "Output"}</dt>
              <dd className="text-right">{format(usage.outputTokens)}</dd>
              <dt>{ru ? "Свободно в окне" : "Window remaining"}</dt>
              <dd className="text-right">
                {format(Math.max(0, windowSize - used))}
              </dd>
            </dl>
            {usage.compacted && (
              <p className="text-xs">
                {ru
                  ? "Агент использовал резюме. Исходные сообщения остались в чате."
                  : "The agent used a summary. Original messages remain in the chat."}
              </p>
            )}
          </>
        ) : (
          <p className="text-xs">
            {ru
              ? "После ответа здесь появится расход токенов по данным модели."
              : "Token usage will appear here after the model replies."}
          </p>
        )}
        {inputLimit && (
          <p className="text-xs text-muted-foreground">
            {ru ? "Лимит входа" : "Input limit"} {format(inputLimit)}.{" "}
            {ru ? "Сжатие истории от" : "History compaction from"}{" "}
            {format(Math.floor(inputLimit * CHAT_COMPACTION_THRESHOLD))}.
          </p>
        )}
        {changed && (
          <p className="text-xs">
            {ru ? "Следующий ответ" : "Next reply"} · {selected.name}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
});
