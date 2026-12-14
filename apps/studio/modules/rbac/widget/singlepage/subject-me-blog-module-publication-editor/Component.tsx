import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { variant, type IComponentProps } from "./interface";

export function Component({ empty }: IComponentProps) {
  const panel =
    "grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6";
  const label = "grid min-w-0 gap-2 text-sm font-semibold";
  const input =
    "w-full min-w-0 rounded-xl border border-border bg-card px-4 py-3 text-sm font-normal";
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={empty ? "Новая статья" : "Редактирование статьи"}
      >
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Профиль автора · Мария Волкова
          </p>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
            <section className={panel} aria-label="Открытая часть">
              <h3 className="text-xl font-semibold">Открытая часть</h3>
              <p className="text-sm text-muted-foreground">
                Заголовок и введение доступны всем после публикации.
              </p>
              <label className={label}>
                Заголовок
                <input
                  className={input}
                  defaultValue={empty ? "" : "Дизайн-система в работе"}
                />
              </label>
              <label className={label}>
                Введение
                <textarea
                  className={input}
                  rows={5}
                  defaultValue={
                    empty
                      ? ""
                      : "Как наша команда редактирует документацию и пересматривает решения."
                  }
                />
              </label>
            </section>
            <fieldset className={panel}>
              <legend className="sr-only">Доступ к статье</legend>
              <h3 className="text-xl font-semibold">Доступ к статье</h3>
              {[
                "Открытая статья",
                "Закрытое продолжение",
                "Платное продолжение",
              ].map((item, index) => (
                <label
                  key={item}
                  className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-4 text-sm"
                >
                  <input
                    type="radio"
                    name="studio-publication-access"
                    defaultChecked={index === (empty ? 0 : 2)}
                  />
                  {item}
                </label>
              ))}
              {!empty && (
                <label className={label}>
                  Продукт для доступа
                  <select className={input}>
                    <option>Практика дизайна · подписка</option>
                  </select>
                </label>
              )}
            </fieldset>
            {!empty && (
              <section className={panel} aria-label="Закрытая часть">
                <h3 className="text-xl font-semibold">Закрытая часть</h3>
                <label className={label}>
                  Продолжение статьи
                  <textarea
                    className={input}
                    rows={5}
                    defaultValue="Что мы проверяем перед выпуском и как фиксируем изменения в документации."
                  />
                </label>
                <label className={label}>
                  Приватное вложение
                  <input type="file" className={input} />
                </label>
              </section>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              className="min-h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              {empty ? "Опубликовать статью" : "Сохранить изменения"}
            </button>
          </div>
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
