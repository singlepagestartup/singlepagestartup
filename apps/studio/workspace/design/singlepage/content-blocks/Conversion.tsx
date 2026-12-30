import { SurfacePatternGuidance } from "../../../utils/components/InterfaceGuidance";
import { ConfirmationDialog } from "../interface-kit/Confirmation";
import { StatusBadge } from "../interface-kit/DataDisplay";
import { useId, useState } from "react";
import { blockStyles } from "./styles";
import { Button, Icon, kit } from "../interface-kit/primitives";

const formats = [
  {
    title: "Самостоятельно",
    review: "Сверка с образцом",
    meetings: "Не входят",
  },
  {
    title: "С наставником",
    review: "Разбор с наставником",
    meetings: "Личные встречи",
  },
];

const label = "text-xs leading-4 text-[var(--workspace-brand-muted)]";
const value = "mt-1 text-sm font-medium leading-[22px]";

export default function Conversion() {
  const group = useId();
  const [notice, setNotice] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  return (
    <div className="grid min-w-0 gap-4">
      <ConfirmationDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Удалить этот проект?"
        description="Локальный пример показывает запрос удаления. Сохранённый проект не удаляется."
        confirmLabel="Удалить проект"
        onConfirm={() => setNotice("В примере запрошено удаление проекта.")}
      />
      <article
        className={blockStyles.panel}
        data-specimen="offer-comparison"
        data-composes="surfaces fields"
      >
        <h3 className="text-lg leading-6 font-semibold">
          Сравнение предложений
        </h3>
        <p className={blockStyles.description}>
          В обоих форматах есть видеоуроки, примеры и задания.
        </p>
        <fieldset className="mt-5 min-w-0">
          <legend className="sr-only">Формат обучения</legend>
          <ul className="grid gap-4 @lg/block:grid-cols-2">
            {formats.map((format, index) => (
              <li
                key={format.title}
                className="relative row-span-3 grid grid-rows-subgrid rounded-2xl border border-[var(--workspace-brand-line)] p-4 hover:bg-[var(--workspace-brand-background)] has-[:checked]:border-[var(--workspace-brand-primary)]/40 has-[:checked]:bg-[var(--workspace-brand-accent)]/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--workspace-brand-focus)] @2xl/block:p-6"
              >
                <h4 className="text-base font-semibold leading-6 @lg/block:text-lg">
                  <label className="flex cursor-pointer items-center justify-between gap-2 after:absolute after:inset-0 after:rounded-2xl">
                    {format.title}
                    <input
                      type="radio"
                      name={group}
                      defaultChecked={index === 0}
                      aria-describedby={`${group}-terms-${index}`}
                      className="size-5 shrink-0 cursor-pointer accent-[var(--workspace-brand-primary)] focus-visible:outline-none"
                    />
                  </label>
                </h4>
                <dl
                  id={`${group}-terms-${index}`}
                  className="row-span-2 grid grid-rows-subgrid"
                >
                  <div className="border-t border-[var(--workspace-brand-line)] pt-4">
                    <dt className={label}>Проверка заданий</dt>
                    <dd className={value}>{format.review}</dd>
                  </div>
                  <div>
                    <dt className={label}>Консультации</dt>
                    <dd className={value}>{format.meetings}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </fieldset>
        <SurfacePatternGuidance
          title="Offer comparison"
          heading="Как показать разницу"
        />
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <dl className="mt-3 grid gap-3 text-xs leading-5">
            <div>
              <dt className="font-semibold">Поверхности и выбор варианта</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                grid gap-4 @lg/block:grid-cols-2
                <br />
                Карточки · row-span-3 grid grid-rows-subgrid
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Условия в одном порядке</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                Подпись · {label}
                <br />
                Значение · {value}
              </dd>
            </div>
          </dl>
        </details>
      </article>

      <article
        data-specimen="contextual-sheet"
        data-composes="surfaces actions icons status fields"
        className={blockStyles.panel}
      >
        <h3 className="text-lg leading-6 font-semibold">Контекстная панель</h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · действия · иконки · статус · поля
        </p>
        <SurfacePatternGuidance title="Contextual sheet" />
        <p className={blockStyles.description}>
          Покажите название и статус проекта над действиями. Отделите удаление
          от остальных кнопок и запросите подтверждение.
        </p>
        <p role="status" className={blockStyles.description}>
          {notice || "Действия в примере не влияют на данные проекта."}
        </p>
        <div className="@container/sheet mt-6 rounded-2xl bg-[var(--workspace-brand-background)] p-3 @xl/block:p-6">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] p-5 @xl/block:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold leading-6 @xs/sheet:text-lg">
                Обжарка кофе
              </h4>
              <StatusBadge status="Draft" />
            </div>
            <dl className="mt-5 text-sm">
              <div className="flex flex-col gap-1 border-t border-[var(--workspace-brand-line)] py-3 @xs/sheet:flex-row @xs/sheet:justify-between @xs/sheet:gap-3">
                <dt className={kit.muted}>Вид</dt>
                <dd>Модель проекта</dd>
              </div>
              <div className="flex flex-col gap-1 border-t border-[var(--workspace-brand-line)] py-3 @xs/sheet:flex-row @xs/sheet:justify-between @xs/sheet:gap-3">
                <dt className={kit.muted}>Видимость</dt>
                <dd>Частный просмотр</dd>
              </div>
            </dl>
            <div className="mt-5 grid gap-2 @md/sheet:grid-cols-3">
              <Button
                variant="secondary"
                className="px-2 @md/sheet:flex-col"
                onClick={() => setNotice("Выбрано редактирование проекта.")}
              >
                <Icon name="pencil-simple" size={16} />
                Изменить
              </Button>
              <Button
                variant="secondary"
                className="px-2 @md/sheet:flex-col"
                onClick={() => setNotice("Выбран просмотр проекта.")}
              >
                <Icon name="eye" size={16} />
                Просмотр
              </Button>
              <Button
                variant="secondary"
                className="px-2 @md/sheet:flex-col"
                onClick={() => setNotice("Выбрана публикация проекта.")}
              >
                <Icon name="upload-simple" size={16} />
                Опубликовать
              </Button>
            </div>
            <div className="mt-5 border-t border-[var(--workspace-brand-line)] pt-5">
              <Button
                variant="danger"
                className="w-full"
                onClick={() => setDeleteOpen(true)}
              >
                <Icon name="trash" size={16} />
                Удалить проект
              </Button>
            </div>
          </div>
        </div>
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2 text-xs leading-5">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <p className={`mt-4 ${kit.muted}`}>
            Панель · w-full max-w-md rounded-2xl border p-5 @xl/block:p-6
            <br />
            Основные кнопки · Button secondary · grid gap-2
            @md/sheet:grid-cols-3
            <br />
            Удаление · Button danger · w-full
            <br />
            Подтверждение · ConfirmationDialog
          </p>
        </details>
      </article>
    </div>
  );
}
