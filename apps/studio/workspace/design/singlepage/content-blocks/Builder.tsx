import { useRef, useState } from "react";
import { downloadMedia } from "../../../utils/media/png";
import {
  pageSourceLimit,
  parseBlockPage,
  serializeBlockPage,
} from "../../../utils/products/blocks";
import { Button, Icon, kit, Surface } from "../interface-kit/primitives";
import { templates } from "./page-examples";
import { PageBlocks } from "./PageBlocks";
import { BlockEditor } from "./BlockEditor";

export default function Builder() {
  const [pages, setPages] = useState(templates);
  const [selected, setSelected] = useState(Object.keys(templates)[0]);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const page = pages[selected];
  async function load(source: File) {
    try {
      if (source.size > pageSourceLimit)
        throw new Error("Сократите страницу до 256 КБ.");
      const next = parseBlockPage(await source.text(), source.name);
      serializeBlockPage(next);
      let name = "Из файла";
      for (let index = 2; pages[name]; index++) name = `Из файла ${index}`;
      setPages((current) => ({ ...current, [name]: next }));
      setSelected(name);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не удалось прочитать страницу.",
      );
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([serializeBlockPage(page)], {
        type: "application/yaml;charset=utf-8",
      }),
    );
    downloadMedia(url, "landing.page.yaml");
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <article
      data-specimen="page-builder"
      data-composes="surfaces actions fields navigation icons metrics comparison-chart activity-timeline filtered-list"
      className="min-w-0 [overflow-wrap:anywhere]"
    >
      <h3 className="sr-only">Сборка страниц</h3>
      <p className={`max-w-prose text-sm leading-[22px] ${kit.muted}`}>
        Выберите макет и нажмите «Настроить», чтобы заменить текст, добавить
        блоки или изменить их порядок. Скачайте страницу до перезагрузки
        вкладки.
      </p>
      <div
        data-export-controls
        className="my-5 flex flex-wrap items-center justify-between gap-3 p-1"
      >
        <div
          role="group"
          aria-label="Макет страницы"
          className="flex flex-wrap gap-1"
        >
          {Object.keys(pages).map((name) => (
            <Button
              variant={selected === name ? "secondary" : "quiet"}
              key={name}
              aria-pressed={selected === name}
              className="px-3"
              onClick={() => {
                setSelected(name);
                setError("");
              }}
            >
              {name}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BlockEditor
            page={page}
            onChange={(next) => {
              setPages({ ...pages, [selected]: next });
              setRevision((previous) => previous + 1);
              setError("");
            }}
          />
          <Button className="px-3" onClick={download}>
            Скачать YAML
            <Icon name="arrow-down" />
          </Button>
        </div>
      </div>
      <Surface>
        <PageBlocks key={`${selected}-${revision}`} page={page} />
      </Surface>
      <div
        data-export-controls
        className="mt-5 grid gap-2 text-sm leading-[22px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">Как использовать в проекте</p>
          <input
            ref={file}
            type="file"
            hidden
            accept=".yaml"
            aria-label="Файл страницы"
            onChange={(event) => {
              const source = event.target.files?.[0];
              event.target.value = "";
              if (source) void load(source);
            }}
          />
          <Button variant="plain" onClick={() => file.current?.click()}>
            <Icon name="upload-simple" />
            Открыть YAML
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-[var(--workspace-brand-danger)]">
            {error}
          </p>
        )}
        <p className={`max-w-prose ${kit.muted}`}>
          Положите <code>landing.page.yaml</code> в папку сайта своего продукта.
          В каталоге проекта укажите путь к файлу в поле <code>source</code>{" "}
          страницы <code>landing</code>. Чтобы продолжить правки здесь, откройте
          скачанный файл.
        </p>
      </div>
    </article>
  );
}
