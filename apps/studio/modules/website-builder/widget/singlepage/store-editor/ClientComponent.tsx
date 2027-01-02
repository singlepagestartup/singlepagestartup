"use client";

import { variant, type IComponentProps } from "./interface";
import { useState } from "react";
import { ArrowUp, Eye } from "lucide-react";
import { Component as Feature } from "../content-feature-split";
import { Component as Rich } from "../content-rich";
import { Component as Default } from "../content-default";
import {
  s,
  stack,
  Panel,
  Add,
  Choice,
  Photos,
  Remove,
  Text,
  uid,
} from "../../../../shared/store-fields";
import type { Block } from "./interface";

function Preview({ block: b }: { block: Block }) {
  if (b.type === "content-feature-split")
    return (
      <Feature
        variant="content-feature-split"
        recordId={b.id}
        title={b.title}
        description={b.body}
        media={b.image ? { src: b.image, alt: b.title } : undefined}
      />
    );
  if (b.type === "content-rich")
    return <Rich variant="content-rich" recordId={b.id} content={b.body} />;
  return (
    <Default
      variant="content-default"
      counterLabel=""
      counterValue=""
      eyebrow=""
      title={b.title}
      description={b.body}
      mediaLabel=""
      mediaSrc={b.image}
      mediaAlt={b.title}
    />
  );
}
export function Component({ value, onChange, en }: IComponentProps) {
  const [preview, set] = useState(false);
  const types = [
    ["content-default", en ? "Text and media" : "Текст и медиа"],
    ["content-feature-split", en ? "Image and description" : "Фото и описание"],
    ["content-rich", en ? "Rich text" : "Форматированный текст"],
  ] as const;
  return (
    <div
      data-module="website-builder"
      data-model="widget"
      data-variant={variant}
      data-ds-block="website-builder.widget.store-editor"
      className="min-w-0"
    >
      <Panel
        title={en ? "Website Builder widgets" : "Виджеты Website Builder"}
        action={
          value.length > 0 && (
            <button
              type="button"
              className={s.secondary}
              onClick={() => set(!preview)}
            >
              <Eye />
              {preview
                ? en
                  ? "Edit"
                  : "Изменить"
                : en
                  ? "Preview"
                  : "Предпросмотр"}
            </button>
          )
        }
      >
        {value.map((b, i) => {
          function patch(change: Partial<Block>) {
            onChange(
              value.map((item) =>
                item.id === b.id ? { ...b, ...change } : item,
              ),
            );
          }
          return preview ? (
            <div
              key={b.id}
              className="min-w-0 overflow-hidden rounded-xl border border-border"
            >
              <Preview block={b} />
            </div>
          ) : (
            <div key={b.id} className={stack + " border-t border-border pt-4"}>
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Choice
                    label={(en ? "Block " : "Блок ") + (i + 1)}
                    options={types}
                    value={b.type}
                    onChange={(type) => patch({ type: type as Block["type"] })}
                  />
                </div>
                {i > 0 && (
                  <button
                    type="button"
                    className={s.secondary + " px-3"}
                    aria-label={en ? "Move up" : "Переместить выше"}
                    onClick={() => {
                      const next = [...value];
                      next.splice(i, 1);
                      next.splice(i - 1, 0, b);
                      onChange(next);
                    }}
                  >
                    <ArrowUp />
                  </button>
                )}
                <Remove
                  en={en}
                  click={() => onChange(value.filter((x) => x.id !== b.id))}
                />
              </div>
              {b.type !== "content-rich" && (
                <Text
                  label={en ? "Heading" : "Заголовок"}
                  value={b.title}
                  onChange={(title) => patch({ title })}
                />
              )}
              <Text
                label={
                  b.type === "content-rich" ? "HTML" : en ? "Text" : "Текст"
                }
                value={b.body}
                area
                onChange={(body) => patch({ body })}
              />
              {b.type !== "content-rich" && (
                <Photos
                  single
                  en={en}
                  value={b.image ? [b.image] : []}
                  onChange={([image]) => patch({ image })}
                />
              )}
            </div>
          );
        })}
        {!preview && (
          <Add
            label={en ? "Add widget" : "Добавить виджет"}
            click={() =>
              onChange([
                ...value,
                { id: uid(), title: "", body: "", type: "content-default" },
              ])
            }
          />
        )}
      </Panel>
    </div>
  );
}
