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
        title="Продукты для публикаций"
      >
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className={panel}>
            <h3 className="text-xl font-semibold">Продукты профиля</h3>
            {empty ? (
              <p className="text-sm text-muted-foreground">
                У этого профиля пока нет продуктов для публикаций.
              </p>
            ) : (
              <ul className="grid gap-2">
                <li className="rounded-xl border border-border p-4 text-sm">
                  <p className="font-semibold">Практика дизайна</p>
                  <p className="text-muted-foreground">
                    Подписка · 990 ₽ в месяц
                  </p>
                </li>
                <li className="rounded-xl border border-border p-4 text-sm">
                  <p className="font-semibold">Руководство по редактуре</p>
                  <p className="text-muted-foreground">
                    Разовая покупка · 1 490 ₽
                  </p>
                </li>
              </ul>
            )}
          </section>
          <section className={panel}>
            <h3 className="text-xl font-semibold">Создать продукт</h3>
            <p className="text-sm text-muted-foreground">
              Используйте один продукт для доступа к нескольким статьям этого
              профиля.
            </p>
            {empty ? (
              <button
                type="button"
                className="min-h-11 justify-self-start rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                Создать магазин
              </button>
            ) : (
              <>
                <label className={label}>
                  Магазин
                  <select className={input}>
                    <option>Студия Волковой</option>
                  </select>
                </label>
                <label className={label}>
                  Название продукта
                  <input className={input} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={label}>
                    Цена
                    <input className={input} inputMode="decimal" />
                  </label>
                  <label className={label}>
                    Тип покупки
                    <select className={input}>
                      <option>Разовая покупка</option>
                      <option>Подписка</option>
                    </select>
                  </label>
                </div>
                <button
                  type="button"
                  className="min-h-11 justify-self-end rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
                >
                  Создать продукт
                </button>
              </>
            )}
          </section>
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
