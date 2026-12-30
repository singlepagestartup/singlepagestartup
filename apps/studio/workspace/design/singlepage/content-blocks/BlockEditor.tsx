import { useDesignPhotos } from "../../../utils/components/InterfaceGuidance";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  artwork,
  blockLimit,
  itemLimits,
  pageBlock,
  serializeBlockPage,
  type BlockPage,
  type PageBlock,
} from "../../../utils/products/blocks";
import {
  Button,
  Checkbox,
  Icon,
  kit,
  Select,
  SquareImage,
} from "../interface-kit/primitives";
import { names, samples } from "./page-examples";

const labels: Record<string, string> = {
  title: "Заголовок",
  description: "Текст",
  action: "Текст ссылки",
  href: "Адрес ссылки",
  image: "Путь к фотографии",
  alt: "Описание фотографии",
  value: "Значение",
  note: "Пояснение",
  unit: "Единица измерения",
  label: "Подпись",
  date: "Дата",
  category: "Категория",
  detail: "Подробности",
  status: "Статус",
  tone: "Цвет статуса",
};
const tones = [
  { value: "neutral", label: "Серый" },
  { value: "review", label: "Янтарный" },
  { value: "success", label: "Зелёный" },
  { value: "archived", label: "Приглушённый" },
];

function Fields({
  value,
  change,
}: {
  value: object;
  change: (patch: Record<string, string | number>) => void;
}) {
  const photos = useDesignPhotos().filter(
    (photo) => artwork.safeParse(photo.src).success,
  );
  return (
    <>
      {Object.entries(value).map(([field, current]) => {
        if (field === "type" || field === "items") return null;
        const label = labels[field];
        if (field === "image" && photos.length)
          return (
            <fieldset key={field} className="grid gap-2">
              <legend className={kit.label}>Фотография</legend>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {photos.map((photo) => (
                  <button
                    type="button"
                    className={`relative cursor-pointer rounded-xl transition-opacity hover:opacity-85 ${kit.focus}`}
                    key={photo.src}
                    onClick={() =>
                      change({ image: photo.src, alt: photo.title })
                    }
                    aria-pressed={current === photo.src}
                    title={photo.title}
                  >
                    <SquareImage
                      alt={photo.title}
                      src={photo.src}
                      className="rounded-xl"
                    />
                    {current === photo.src && (
                      <span className="absolute end-1 bottom-1 grid size-5 place-items-center rounded-full bg-[var(--workspace-brand-accent)] text-[var(--workspace-brand-on-accent)]">
                        <Icon name="check" size={14} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {!photos.some((photo) => photo.src === current) && (
                <p className={`text-xs ${kit.muted}`}>
                  На странице используется другая фотография.
                </p>
              )}
            </fieldset>
          );
        const props = {
          className: `${kit.field} font-normal`,
          required: true,
          value: Number.isNaN(current) ? "" : current,
          onChange: (
            event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
          ) => {
            const text = event.target.value;
            change({
              [field]:
                typeof current === "number"
                  ? text === ""
                    ? NaN
                    : Number(text)
                  : text,
            });
          },
        };
        return (
          <label key={field} className={`grid min-w-0 gap-1.5 ${kit.label}`}>
            {label}
            {field === "tone" ? (
              <Select
                options={tones}
                aria-label={label}
                value={current}
                onValueChange={(tone) => change({ tone })}
              />
            ) : field === "description" ? (
              <textarea rows={3} {...props} />
            ) : typeof current === "number" ? (
              <input type="number" step="any" min={0} {...props} />
            ) : (
              <input {...props} />
            )}
          </label>
        );
      })}
    </>
  );
}

function EditBlock({
  block,
  onSave,
  onBack,
}: {
  block: PageBlock;
  onSave: (next: PageBlock) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState(block);
  const [error, setError] = useState("");
  const items = "items" in draft ? draft.items : [];
  const change = (patch: object) => {
    setDraft({ ...draft, ...patch });
    setError("");
  };
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        const result = pageBlock.safeParse(draft);
        if (result.success) {
          onSave(result.data);
          return;
        }
        const issue = result.error.issues[0];
        const field = String(issue.path.at(-1));
        const row =
          issue.path[0] === "items" && typeof issue.path[1] === "number"
            ? `Строка ${issue.path[1] + 1}. `
            : "";
        setError(
          row +
            (issue.code === "custom" || field === "image"
              ? issue.message
              : issue.code === "too_big"
                ? `Поле «${labels[field]}» допускает до ${issue.maximum}.`
                : `Проверьте поле «${labels[field]}».`),
        );
      }}
    >
      <div className="grid flex-1 content-start gap-5 overflow-y-auto p-5">
        <Fields value={draft} change={change} />
        {items.map((item, index) => (
          <fieldset
            key={index}
            className="grid min-w-0 gap-3 border-t border-[var(--workspace-brand-line)] pt-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Строка {index + 1}</span>
              <Button
                variant="dangerIcon"
                aria-label={`Удалить строку ${index + 1}`}
                disabled={items.length === 1}
                onClick={() =>
                  change({ items: items.filter((_, i) => i !== index) })
                }
              >
                <Icon name="trash" />
              </Button>
            </div>
            <Fields
              value={item}
              change={(patch) =>
                change({
                  items: items.map((entry, i) =>
                    i === index ? { ...entry, ...patch } : entry,
                  ),
                })
              }
            />
          </fieldset>
        ))}
        {items.length > 0 && (
          <Button
            variant="secondary"
            disabled={
              "items" in draft && items.length >= itemLimits[draft.type]
            }
            onClick={() =>
              change({ items: [...items, items[items.length - 1]] })
            }
          >
            <Icon name="plus" />
            Добавить строку
          </Button>
        )}
      </div>
      <div className="border-t border-[var(--workspace-brand-line)] p-5">
        {error && (
          <p
            role="alert"
            className="mb-3 text-sm text-[var(--workspace-brand-danger)]"
          >
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onBack}>
            Назад
          </Button>
          <Button type="submit">Готово</Button>
        </div>
      </div>
    </form>
  );
}

function BlockList({
  page,
  apply,
}: {
  page: BlockPage;
  apply: (value: BlockPage) => void;
}) {
  const [compact, setCompact] = useState(page.density === "compact");
  const [blocks, setBlocks] = useState(page.blocks);
  const [active, setActive] = useState<number>();
  const [adding, setAdding] = useState<PageBlock["type"]>("steps");
  const [error, setError] = useState("");
  function move(index: number, to: number) {
    const next = blocks.slice();
    next.splice(to, 0, ...next.splice(index, 1));
    setBlocks(next);
  }
  return (
    <>
      <div className="flex items-start justify-between gap-3 border-b border-[var(--workspace-brand-line)] p-5">
        <div className="grid gap-1">
          <Dialog.Title className="text-xl font-semibold">
            {active === undefined
              ? "Состав страницы"
              : names[blocks[active].type]}
          </Dialog.Title>
          <Dialog.Description className={`text-sm leading-5 ${kit.muted}`}>
            {active === undefined
              ? "Выберите блок, чтобы изменить текст и данные."
              : "Нажмите «Готово», затем примените изменения ко всей странице."}
          </Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <Button variant="icon" aria-label="Закрыть без изменений">
            <Icon name="x" />
          </Button>
        </Dialog.Close>
      </div>
      {active !== undefined ? (
        <EditBlock
          block={blocks[active]}
          onBack={() => setActive(undefined)}
          onSave={(value) => {
            setBlocks(blocks.map((block, i) => (i === active ? value : block)));
            setActive(undefined);
          }}
        />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            <label className="mt-5 mb-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
              <Checkbox
                checked={compact}
                onChange={(event) => setCompact(event.target.checked)}
              />
              Компактные отступы
            </label>
            <ol className="divide-y divide-[var(--workspace-brand-line)]">
              {blocks.map((block, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-x-1 py-2"
                >
                  <Button
                    variant="quiet"
                    className="min-w-0 flex-[1_1_9rem] justify-start px-2 py-3 text-left"
                    aria-label={`Изменить блок ${index + 1}`}
                    onClick={() => setActive(index)}
                  >
                    <Icon name="pencil-simple" size={16} />
                    <span className="grid min-w-0 gap-1">
                      <span className={`text-xs font-normal ${kit.muted}`}>
                        {names[block.type]}
                      </span>
                      <span className="truncate text-[var(--workspace-brand-foreground)]">
                        {block.title}
                      </span>
                    </span>
                  </Button>
                  <div className="ms-auto flex">
                    <Button
                      variant="icon"
                      aria-label={`Поднять блок ${index + 1}`}
                      disabled={!index}
                      onClick={() => move(index, index - 1)}
                    >
                      <Icon name="arrow-down" className="rotate-180" />
                    </Button>
                    <Button
                      variant="icon"
                      aria-label={`Опустить блок ${index + 1}`}
                      disabled={index === blocks.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <Icon name="arrow-down" />
                    </Button>
                    <Button
                      variant="dangerIcon"
                      aria-label={`Удалить блок ${index + 1}`}
                      disabled={blocks.length === 1}
                      onClick={() =>
                        setBlocks(blocks.filter((_, i) => i !== index))
                      }
                    >
                      <Icon name="trash" />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <Select
                aria-label="Тип блока"
                value={adding}
                options={Object.entries(names).map(([value, label]) => ({
                  value,
                  label,
                }))}
                onValueChange={(value) => setAdding(value as PageBlock["type"])}
              />
              <Button
                variant="secondary"
                disabled={blocks.length >= blockLimit}
                aria-label="Добавить блок"
                onClick={() => setBlocks([...blocks, samples[adding]])}
              >
                <Icon name="plus" />
                <span className="hidden sm:inline">Добавить</span>
              </Button>
            </div>
          </div>
          <div className="border-t border-[var(--workspace-brand-line)] p-5">
            {error && (
              <p
                role="alert"
                className="mb-3 text-sm text-[var(--workspace-brand-danger)]"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="secondary">Отмена</Button>
              </Dialog.Close>
              <Button
                onClick={() => {
                  const next: BlockPage = {
                    ...page,
                    density: compact ? "compact" : "comfortable",
                    blocks,
                  };
                  try {
                    serializeBlockPage(next);
                    apply(next);
                  } catch {
                    setError("Страница больше 256 КБ. Удалите часть записей.");
                  }
                }}
              >
                Применить
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export function BlockEditor({
  page,
  onChange,
}: {
  page: BlockPage;
  onChange: (page: BlockPage) => void;
}) {
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="secondary" className="px-3">
          <Icon name="pencil-simple" />
          Настроить
        </Button>
      </Dialog.Trigger>
      <div ref={setPortal} className="contents" />
      {portal && (
        <Dialog.Portal container={portal}>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--workspace-brand-primary)]/35" />
          <Dialog.Content className="fixed inset-y-0 end-0 z-[60] flex w-full max-w-[30rem] flex-col bg-[var(--workspace-brand-surface)] text-[var(--workspace-brand-foreground)] shadow-xl focus:outline-none">
            <BlockList
              page={page}
              apply={(next) => {
                onChange(next);
                setOpen(false);
              }}
            />
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
