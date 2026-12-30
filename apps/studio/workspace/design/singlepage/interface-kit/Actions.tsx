import { useEffect, useId, useRef, useState } from "react";
import { Button, Icon, Specimen, kit } from "./primitives";
import { ConfirmationDialog } from "./Confirmation";

export default function Actions() {
  const groupId = useId();
  const [resetOpen, setResetOpen] = useState(false);
  const [notes, setNotes] = useState(0);
  const [preview, setPreview] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingResult, setLoadingResult] = useState("");
  const [size, setSize] = useState("Обычный");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function runLoadingDemo() {
    setLoading(true);
    setLoadingResult("");
    timer.current = setTimeout(() => {
      setLoading(false);
      setLoadingResult("Демонстрация загрузки завершена.");
    }, 1200);
  }

  return (
    <div className="grid gap-4">
      <Specimen
        id="actions"
        title="Действия"
        description="Добавьте заметку, откройте просмотр и попробуйте сбросить записи. Проверьте каждую кнопку мышью и клавишей Tab."
        states={[
          "обычное",
          "наведение",
          "нажатие",
          "клавиатурный фокус",
          "недоступно",
          "загрузка",
          "кнопка с иконкой",
        ]}
        usage="Текстовое действие занимает ширину надписи. Наведение подчёркивает текст или показывает всю область кнопки. При нажатии заливка темнеет. Контур фокуса виден и без мыши. Красная кнопка открывает подтверждение."
        recipe={`Primary: ${kit.button}\nSecondary: ${kit.secondary}\nPlain: ${kit.plain}\nIcon: ${kit.icon}\nDestructive: ${kit.danger}\nRemove: ${kit.dangerIcon}`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={() => setNotes((value) => value + 1)}>
            <Icon name="plus" />
            Добавить заметку
          </Button>
          <Button
            variant="secondary"
            onClick={() => setPreview((value) => !value)}
            aria-expanded={preview}
            aria-controls={`${groupId}-preview`}
          >
            <Icon name="eye" />
            {preview ? "Скрыть просмотр" : "Посмотреть заметки"}
          </Button>
          <Button
            variant="plain"
            onClick={() => setPreview(false)}
            disabled={!preview}
          >
            Отмена
          </Button>
          <Button variant="secondary" disabled>
            Недоступно
          </Button>
        </div>
        <p className={`mt-4 text-sm ${kit.muted}`} role="status">
          Добавлено заметок в примере — {notes}
        </p>
        <div
          id={`${groupId}-preview`}
          hidden={!preview}
          className={`mt-4 ${kit.card} bg-[var(--workspace-brand-background)]`}
        >
          <p className="text-sm font-semibold">Заметки проекта</p>
          <p className={`mt-2 text-sm ${kit.muted}`}>
            {notes
              ? `Всего заметок — ${notes}. Можно начинать проверку.`
              : "Добавьте заметку, чтобы начать пример."}
          </p>
        </div>
        <div className="mt-6 grid gap-6 border-t border-[var(--workspace-brand-line)] pt-6 sm:grid-cols-2">
          <div>
            <h4 className={kit.label}>Размеры</h4>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                aria-pressed={size === "Компактный"}
                className="min-h-11 px-3 text-xs aria-pressed:border-[var(--workspace-brand-muted)] aria-pressed:bg-[var(--workspace-brand-background)]"
                onClick={() => setSize("Компактный")}
              >
                Компактный
              </Button>
              <Button
                variant="secondary"
                aria-pressed={size === "Обычный"}
                className="aria-pressed:border-[var(--workspace-brand-muted)] aria-pressed:bg-[var(--workspace-brand-background)]"
                onClick={() => setSize("Обычный")}
              >
                Обычный
              </Button>
              <Button
                variant="secondary"
                aria-pressed={size === "Крупный"}
                className="min-h-14 px-6 text-base aria-pressed:border-[var(--workspace-brand-muted)] aria-pressed:bg-[var(--workspace-brand-background)]"
                onClick={() => setSize("Крупный")}
              >
                Крупный
              </Button>
              <Button
                variant="icon"
                aria-label="Добавить пример заметки"
                onClick={() => setNotes((value) => value + 1)}
              >
                <Icon name="plus" />
              </Button>
            </div>
            <p className={`mt-3 text-xs ${kit.muted}`} role="status">
              Последний выбранный размер: {size}
            </p>
          </div>
          <div>
            <h4 className={kit.label}>Загрузка</h4>
            <div className="mt-3">
              <Button
                variant="secondary"
                onClick={runLoadingDemo}
                disabled={loading}
                aria-busy={loading}
              >
                {loading ? (
                  <Icon name="gear-six" className="motion-safe:animate-spin" />
                ) : (
                  <Icon name="arrow-right" />
                )}
                Попробовать загрузку
              </Button>
            </div>
            <p className={`mt-3 min-h-5 text-xs ${kit.muted}`} role="status">
              {loading
                ? "Загрузка…"
                : loadingResult || "Во время загрузки кнопка сохраняет размер."}
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--workspace-brand-line)] pt-5">
          <div className="min-w-0 flex-[1_1_15rem]">
            <h4 className={kit.label}>Удаление данных</h4>
            <p
              className={`mt-1 max-w-prose text-sm leading-[22px] ${kit.muted}`}
            >
              Сброс очистит только заметки этого примера. Перед удалением
              появится окно подтверждения.
            </p>
          </div>
          <Button
            variant="danger"
            onClick={() => setResetOpen(true)}
            disabled={notes === 0 && !preview}
          >
            <Icon name="trash" />
            Сбросить заметки
          </Button>
        </div>
        <ConfirmationDialog
          open={resetOpen}
          onOpenChange={setResetOpen}
          title="Сбросить заметки?"
          description="Удалить все заметки этого примера и закрыть их просмотр."
          confirmLabel="Сбросить заметки"
          onConfirm={() => {
            setNotes(0);
            setPreview(false);
          }}
        />
      </Specimen>
    </div>
  );
}
