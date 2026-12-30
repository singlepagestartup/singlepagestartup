import { SurfacePatternGuidance } from "../../../utils/components/InterfaceGuidance";
import { ConfirmationDialog } from "../interface-kit/Confirmation";
import { StatusBadge } from "../interface-kit/DataDisplay";
import { useState } from "react";
import { blockStyles } from "./styles";
import { Button, Icon, kit } from "../interface-kit/primitives";

export default function Conversion() {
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
      <p className="max-w-prose text-sm leading-[22px] text-[var(--workspace-brand-muted)]">
        Здесь можно попробовать действия на примерах. Данные проекта останутся
        без изменений.
      </p>
      <p
        role="status"
        className="max-w-prose text-sm leading-[22px] text-[var(--workspace-brand-muted)]"
      >
        {notice}
      </p>
      <article
        className={blockStyles.panel}
        data-specimen="offer-comparison"
        data-composes="surfaces actions"
      >
        <h3 className="text-lg leading-6 font-semibold">
          Сравнение предложений
        </h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · действия
        </p>
        <SurfacePatternGuidance title="Offer comparison" />
        <p className={blockStyles.description}>
          Расположите условия в одном порядке, чтобы их было легко сравнить.
          Выделите один вариант и выровняйте кнопки по нижнему краю.
        </p>
        <div className="mt-6 grid gap-4 @2xl/block:grid-cols-2">
          <div className="flex flex-col rounded-2xl bg-[var(--workspace-brand-primary)] p-6 text-[var(--workspace-brand-on-primary)]">
            <p className="text-sm font-medium text-[var(--workspace-brand-muted-on-primary)]">
              Обучение
            </p>
            <h4 className="mt-3 text-balance text-2xl font-semibold leading-7">
              Самостоятельно
            </h4>
            <p className="mt-4 text-sm leading-[22px] text-[var(--workspace-brand-muted-on-primary)]">
              Смотрите уроки и выполняйте задания в удобном темпе.
            </p>
            <p className="mt-6 text-lg font-semibold">Материалы курса</p>
            <p className="mt-2 text-sm leading-[22px] text-[var(--workspace-brand-muted-on-primary)]">
              Видеоуроки, примеры и упражнения для самопроверки.
            </p>
            <div className="mt-auto pt-6">
              <Button
                variant="primary"
                className={blockStyles.onDark}
                onClick={() =>
                  setNotice("Выбрана программа для самостоятельного обучения.")
                }
              >
                Посмотреть программу
                <Icon name="arrow-right" size={16} />
              </Button>
            </div>
          </div>
          <div className="flex flex-col rounded-2xl border border-[var(--workspace-brand-line)] bg-[var(--workspace-brand-background)] p-6">
            <p className="text-sm font-medium text-[var(--workspace-brand-muted)]">
              Обучение
            </p>
            <h4 className="mt-3 text-balance text-2xl font-semibold leading-7">
              С сопровождением
            </h4>
            <p className="mt-4 text-sm leading-[22px] text-[var(--workspace-brand-muted)]">
              Разбирайте задания с наставником и получайте советы по работе.
            </p>
            <p className="mt-6 text-lg font-semibold">
              Материалы и консультации
            </p>
            <p className={blockStyles.description}>
              Все материалы курса и личные встречи с наставником.
            </p>
            <div className="mt-auto pt-6">
              <Button
                variant="secondary"
                onClick={() => setNotice("Выбрана программа с наставником.")}
              >
                Посмотреть программу
                <Icon name="arrow-right" size={16} />
              </Button>
            </div>
          </div>
        </div>
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <dl className="mt-3 grid gap-3 text-xs leading-5">
            <div>
              <dt className="font-semibold">Сетка сравнения</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid gap-4 @2xl/block:grid-cols-2
                <br />
                Положение кнопок · mt-auto pt-6
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Выделенный путь</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                flex flex-col rounded-2xl bg-[var(--workspace-brand-primary)]
                p-6 text-[var(--workspace-brand-on-primary)]
                <br />
                Фокус кнопки · {blockStyles.onDark}
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Обычный путь</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                flex flex-col rounded-2xl border
                border-[var(--workspace-brand-line)]
                bg-[var(--workspace-brand-background)] p-6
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
