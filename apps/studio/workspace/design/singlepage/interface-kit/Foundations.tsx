import { useId, useState } from "react";
import { Button, Icon, Specimen, kit, type IconName } from "./primitives";
import { StarFilled } from "../../../utils/components/ModuleIcons";
import { IconRules } from "../../../utils/components/InterfaceGuidance";

const icons: { name: IconName; label: string }[] = [
  { name: "arrow-right", label: "Вперёд" },
  { name: "arrow-down", label: "Вниз" },
  { name: "caret-down", label: "Раскрыть выбор" },
  { name: "arrow-up-right", label: "Открыть ссылку" },
  { name: "file-text", label: "Файл" },
  { name: "folder-open", label: "Папка" },
  { name: "check", label: "Подтвердить" },
  { name: "x", label: "Закрыть" },
  { name: "stack", label: "Слои" },
  { name: "globe", label: "Сайт" },
  { name: "chat-circle", label: "Чат" },
  { name: "plus", label: "Добавить" },
  { name: "pencil-simple", label: "Изменить" },
  { name: "eye", label: "Просмотр" },
  { name: "upload-simple", label: "Загрузить" },
  { name: "gear-six", label: "Настройки" },
  { name: "trash", label: "Удалить" },
  { name: "question", label: "Помощь" },
  { name: "star", label: "Рейтинг · контур" },
];
const iconGrid = "grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6";
const darkSurface =
  "rounded-2xl bg-[var(--workspace-brand-background)] p-5 text-[var(--workspace-brand-foreground)] sm:p-6 [--workspace-brand-background:#18232A] [--workspace-brand-surface:#24323B] [--workspace-brand-foreground:#FFFFFF] [--workspace-brand-muted:#C4CDD3] [--workspace-brand-line:#44525C] [--workspace-brand-focus:var(--workspace-brand-focus-inverse)]";

export default function Foundations() {
  const nameId = useId();
  const [name, setName] = useState("Обжарка кофе");
  const [savedName, setSavedName] = useState("");

  return (
    <div className="grid gap-4">
      <Specimen
        id="icons"
        title="Иконки"
        description="Поставьте значок рядом с подписью и проверьте, что взгляд сначала находит текст. Размер зависит от роли значка."
        states={[
          "12 px в пути страницы",
          "16 px рядом с подписью",
          "20 px в карточке",
          "24 px в пустом состоянии",
          "наследуемый цвет",
          "декоративный SVG",
        ]}
        usage="Значок по центру строки помогает узнать объект. Разделитель находится между ссылками и не входит в область нажатия. Галочка 14px внутри флажка 20px, галочка 16px внутри отметки выбора 24px. Декоративные SVG скрыты от вспомогательных технологий; кнопке-иконке нужно доступное имя. Геометрия официальная."
        recipe={`Gallery: ${iconGrid}\n12/14/16/20/24 px · size-3 / size-3.5 / size-4 / size-5 / size-6\nSVG: viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"`}
      >
        <IconRules />
        <p className={`my-5 text-sm ${kit.muted}`}>
          <a
            href="https://github.com/phosphor-icons/core/tree/2b75f3ad12b420c9504ef05df8d2564a28f8500e"
            target="_blank"
            rel="noopener noreferrer"
            className={`rounded-sm underline underline-offset-4 ${kit.focus}`}
          >
            Официальная библиотека
          </a>
          {" · "}
          <a
            href="/workspace-assets/singlepage/icons/phosphor/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            className={`rounded-sm underline underline-offset-4 ${kit.focus}`}
          >
            Лицензия MIT
          </a>
        </p>
        <dl className="mb-6 grid gap-5 rounded-2xl border border-[var(--workspace-brand-line)] p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className={`mb-2 text-xs ${kit.muted}`}>Разделитель · 12 px</dt>
            <dd className="flex flex-wrap items-center gap-2 text-sm">
              <span className={kit.muted}>Проект</span>
              <Icon
                name="caret-right"
                size={12}
                className={`${kit.muted} opacity-70`}
              />
              <span className="font-semibold">Заметки</span>
            </dd>
          </div>
          <div>
            <dt className={`mb-2 text-xs ${kit.muted}`}>
              Рядом с текстом · 16 px
            </dt>
            <dd className="flex items-center gap-2 text-sm font-semibold">
              <Icon name="stack" size={16} className={kit.muted} />
              Материалы
            </dd>
          </div>
          <div>
            <dt className={`mb-2 text-xs ${kit.muted}`}>Тип записи · 20 px</dt>
            <dd className="flex items-center gap-3 text-sm font-semibold">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--workspace-brand-background)]">
                <Icon name="file-text" size={20} className={kit.muted} />
              </span>
              Черновик
            </dd>
          </div>
        </dl>
        <div className={iconGrid}>
          {icons.map((icon) => (
            <div
              key={icon.name}
              className="rounded-xl bg-[var(--workspace-brand-background)] px-4 py-4"
            >
              <div className="flex h-6 items-center gap-3">
                <Icon name={icon.name} />
                <Icon name={icon.name} size={24} />
              </div>
              <p className="mt-3 text-xs font-medium">{icon.label}</p>
              <p className={`mt-1 text-xs ${kit.muted}`}>20 / 24 px</p>
            </div>
          ))}
          <div className="rounded-xl bg-[var(--workspace-brand-background)] px-4 py-4">
            <div className="flex h-6 items-center gap-3">
              <StarFilled />
              <StarFilled size={24} className="h-6 w-6" />
            </div>
            <p className="mt-3 text-xs font-medium">Рейтинг · заливка</p>
            <p className={`mt-1 text-xs ${kit.muted}`}>20 / 24 px</p>
          </div>
        </div>
      </Specimen>

      <Specimen
        id="dark-pair"
        title="Тёмная пара"
        description="На графитовом фоне светло-серый контур отмечает фокус. На лаймовой кнопке текст остаётся графитовым."
        states={[
          "тёмная поверхность",
          "выделенное поле",
          "focus",
          "primary",
          "secondary",
          "сохранено локально",
        ]}
        usage="Токены поверхности, текста, вторичного текста, границы и фокуса меняются вместе. Accent и on-accent согласованы между темами."
        recipe={`${darkSurface}\nPrimary: ${kit.button}\nField: ${kit.field}`}
      >
        <div className={darkSurface}>
          <p className={`text-xs font-medium ${kit.muted}`}>
            Настройки проекта
          </p>
          <h4 className="mt-3 text-3xl font-semibold leading-tight">
            Сосредоточьтесь на следующей идее.
          </h4>
          <form
            className="mt-6 grid max-w-lg gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) setSavedName(name.trim());
            }}
          >
            <label className={kit.label} htmlFor={nameId}>
              Название проекта
            </label>
            <input
              id={nameId}
              className={kit.field}
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setSavedName("");
              }}
            />
            <div className="mt-2 flex flex-wrap gap-3">
              <Button type="submit" disabled={!name.trim()}>
                <Icon name="check" />
                Сохранить в примере
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setName("Обжарка кофе");
                  setSavedName("");
                }}
              >
                Сбросить
              </Button>
            </div>
            <p className={`min-h-5 text-xs ${kit.muted}`} role="status">
              {savedName
                ? `Сохранено здесь: ${savedName}`
                : "Изменения остаются в этом образце."}
            </p>
          </form>
        </div>
      </Specimen>
      <Specimen
        inline
        id="spacing"
        title="Отступы и форма"
        description="У связанных элементов меньше расстояние между ними. Группу отделяет больший промежуток."
      >
        <div className="@container/rhythm">
          <div className="grid gap-8 @[34rem]/rhythm:grid-cols-2">
            <dl className="grid content-start gap-4">
              {[
                [4, "Заголовок и пояснение"],
                [8, "Подпись и поле"],
                [12, "Соседние действия"],
                [16, "Связанные элементы"],
                [20, "Поля карточки"],
                [24, "Рабочие секции"],
                [32, "Крупные разделы"],
              ].map(([size, description]) => (
                <div
                  key={size}
                  className="grid grid-cols-[2.75rem_2rem_1fr] items-center gap-3 text-sm"
                >
                  <dt className="font-medium tabular-nums">{size} px</dt>
                  <dd
                    aria-hidden="true"
                    className="h-2 rounded-sm bg-[var(--workspace-brand-muted)]"
                    style={{ width: size }}
                  />
                  <dd className={kit.muted}>{description}</dd>
                </div>
              ))}
            </dl>
            <dl className="grid content-start gap-4">
              {[
                ["rounded-xl", "12 px", "Кнопки и поля"],
                ["rounded-2xl", "16 px", "Карточки"],
                ["rounded-3xl", "24 px", "Крупные панели"],
                ["rounded-full", "Овал", "Статусы"],
              ].map(([shape, size, description]) => (
                <div key={shape} className="flex items-center gap-4 text-sm">
                  <dt
                    className={`grid h-12 w-20 shrink-0 place-items-center border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-background)] font-medium ${shape}`}
                  >
                    {size}
                  </dt>
                  <dd className={kit.muted}>{description}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Specimen>
    </div>
  );
}
