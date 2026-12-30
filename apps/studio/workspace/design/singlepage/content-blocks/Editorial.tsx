import { SurfacePatternGuidance } from "../../../utils/components/InterfaceGuidance";
import { useState } from "react";
import { blockStyles } from "./styles";
import { Button, Icon, kit, SquareImage } from "../interface-kit/primitives";

export default function Editorial() {
  const [notice, setNotice] = useState("");
  return (
    <div className="grid min-w-0 gap-4">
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
        data-specimen="editorial-entry"
        data-composes="surfaces actions icons"
      >
        <h3 className="text-lg leading-6 font-semibold">Вводная композиция</h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · действия · иконки
        </p>
        <SurfacePatternGuidance title="Editorial entry" />
        <p className={blockStyles.description}>
          Ставьте короткий заголовок и одно действие на однотонной панели рядом
          с фотографией. Так контраст текста сохранится при смене снимка.
        </p>
        <div className="mt-6 grid overflow-hidden rounded-2xl @2xl/block:grid-cols-2">
          <div className="relative aspect-square min-w-0 @2xl/block:aspect-auto">
            <SquareImage
              src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-photography-business-conversation-square.png"
              alt="Два человека обсуждают свой бизнес."
              loading="lazy"
              className="absolute inset-0 h-full w-full aspect-auto object-cover"
            />
          </div>
          <div className="flex flex-col justify-center bg-[var(--workspace-brand-primary)] p-6 text-[var(--workspace-brand-on-primary)] sm:p-8">
            <p className="text-sm font-medium text-[var(--workspace-brand-muted-on-primary)]">
              Описание проекта
            </p>
            <h4 className="mt-4 text-balance text-2xl font-semibold leading-7 @xl/block:text-3xl @xl/block:leading-9">
              Соберите материалы в одном месте
            </h4>
            <p className="mt-4 max-w-prose text-sm leading-[22px] text-[var(--workspace-brand-muted-on-primary)]">
              Объедините заметки, документы и фотографии. Из них можно составить
              первое описание проекта.
            </p>
            <div className="mt-6">
              <Button
                variant="primary"
                className={blockStyles.onDark}
                onClick={() => setNotice("Выбрана организация материалов.")}
              >
                Организовать материалы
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
              <dt className="font-semibold">Композиция</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid overflow-hidden rounded-2xl @2xl/block:grid-cols-2
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Панель утверждения</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                flex flex-col justify-center bg-[var(--workspace-brand-primary)]
                p-6 text-[var(--workspace-brand-on-primary)] sm:p-8
                <br />
                Фокус кнопки · {blockStyles.onDark}
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Рамка фотографии</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                Рамка · relative aspect-square @2xl/block:aspect-auto
                <br />
                Изображение · absolute inset-0 h-full w-full aspect-auto
                object-cover
              </dd>
            </div>
          </dl>
        </details>
      </article>
      <article
        className={blockStyles.panel}
        data-specimen="numbered-steps"
        data-composes="surfaces structured-list"
      >
        <h3 className="text-lg leading-6 font-semibold">Нумерованные шаги</h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · структурированный список
        </p>
        <p className={blockStyles.description}>
          Номер показывает порядок шагов. Назовите действие в заголовке и
          уточните в одном предложении, что нужно сделать.
        </p>
        <ol className="mt-6 grid list-none gap-4 p-0 @2xl/block:grid-cols-3">
          <li className="rounded-2xl bg-[var(--workspace-brand-background)] p-5 sm:p-6">
            <span
              className="text-sm font-medium tabular-nums text-[var(--workspace-brand-muted)]"
              aria-hidden="true"
            >
              01
            </span>
            <h4 className="mt-3 text-base font-semibold leading-6">
              Соберите материалы
            </h4>
            <p className={blockStyles.description}>
              Загрузите файлы или запишите идею проекта.
            </p>
          </li>
          <li className="rounded-2xl bg-[var(--workspace-brand-background)] p-5 sm:p-6">
            <span
              className="text-sm font-medium tabular-nums text-[var(--workspace-brand-muted)]"
              aria-hidden="true"
            >
              02
            </span>
            <h4 className="mt-3 text-base font-semibold leading-6">
              Проверьте описание
            </h4>
            <p className={blockStyles.description}>
              Исправьте неточности и отметьте открытые вопросы.
            </p>
          </li>
          <li className="rounded-2xl bg-[var(--workspace-brand-background)] p-5 sm:p-6">
            <span
              className="text-sm font-medium tabular-nums text-[var(--workspace-brand-muted)]"
              aria-hidden="true"
            >
              03
            </span>
            <h4 className="mt-3 text-base font-semibold leading-6">
              Откройте страницу
            </h4>
            <p className={blockStyles.description}>
              Посмотрите, как выглядят текст и изображения на странице.
            </p>
          </li>
        </ol>
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <dl className="mt-3 grid gap-3 text-xs leading-5">
            <div>
              <dt className="font-semibold">Упорядоченная сетка</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid list-none gap-4 p-0 @2xl/block:grid-cols-3
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Шаг</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                rounded-2xl bg-[var(--workspace-brand-background)] p-5 sm:p-6
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Номер шага</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                text-sm font-medium tabular-nums
                text-[var(--workspace-brand-muted)]
              </dd>
            </div>
          </dl>
        </details>
      </article>
      <article
        className={blockStyles.panel}
        data-specimen="media-and-text"
        data-composes="surfaces actions icons"
      >
        <h3 className="text-lg leading-6 font-semibold">Иллюстрация и текст</h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · действия · иконки
        </p>
        <p className={blockStyles.description}>
          На белом фоне иллюстрация и текст образуют единый блок. В заголовке
          объясните, как связаны объекты на рисунке.
        </p>
        <div className="mt-6 grid items-center gap-6 @2xl/block:grid-cols-2 @2xl/block:gap-10">
          <SquareImage
            src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-illustration-module-hierarchy-cool-square.png"
            alt="Готовые модули соединены с общей программной основой."
            loading="lazy"
            className="block h-auto w-full rounded-2xl"
          />
          <div>
            <p className="text-sm font-medium text-[var(--workspace-brand-muted)]">
              Готовая основа
            </p>
            <h4 className="mt-3 text-balance text-2xl font-semibold leading-7 @xl/block:text-3xl @xl/block:leading-9">
              Общие модули для вашего продукта
            </h4>
            <p className="mt-4 max-w-prose text-sm leading-[22px] text-[var(--workspace-brand-muted)]">
              Начните с готовых модулей и настройте их под задачи бизнеса.
            </p>
            <div className="mt-6">
              <Button
                variant="secondary"
                onClick={() => setNotice("Выбран обзор фреймворка.")}
              >
                Изучить фреймворк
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
              <dt className="font-semibold">Композиция</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid items-center gap-6 @2xl/block:grid-cols-2
                @2xl/block:gap-10
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Иллюстрация</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                block h-auto w-full rounded-2xl
              </dd>
            </div>
          </dl>
        </details>
      </article>
    </div>
  );
}
