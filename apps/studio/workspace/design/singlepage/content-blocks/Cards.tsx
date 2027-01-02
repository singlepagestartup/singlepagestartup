import { SurfacePatternGuidance } from "../../../utils/components/InterfaceGuidance";
import { StatusBadge } from "../interface-kit/DataDisplay";
import { useState } from "react";
import { blockStyles } from "./styles";
import {
  Button,
  Icon,
  kit,
  Surface,
  SquareImage,
} from "../interface-kit/primitives";

const features = [
  {
    icon: "file-text",
    title: "Материалы",
    description: "Начните со своих заметок, документов и изображений.",
  },
  {
    icon: "chat-circle",
    title: "Контекст проекта",
    description: "Обсуждайте идеи с учётом уже принятых решений.",
  },
  {
    icon: "stack",
    title: "Готовая основа",
    description: "Соберите первую версию из готовых модулей.",
  },
  {
    icon: "globe",
    title: "Инфраструктура",
    description: "Используйте свой репозиторий и сервер.",
  },
] as const;

export default function Cards() {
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
        data-specimen="content-card"
        data-composes="surfaces"
      >
        <h3 className="text-lg leading-6 font-semibold">Фотокарточки</h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности
        </p>
        <SurfacePatternGuidance title="Repeated item grid" />
        <p className={blockStyles.description}>
          Используйте изображения одной формы и одинаковые отступы для подписей.
          Тогда заголовки начнутся на одной линии.
        </p>
        <div className="mt-6 grid gap-4 @2xl/block:grid-cols-3">
          <Surface as="figure">
            <SquareImage
              src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-photography-business-conversation-square.png"
              alt="Два человека обсуждают свой бизнес."
              loading="lazy"
            />
            <figcaption className="p-5">
              <p className="text-base font-semibold">Деловой разговор</p>
              <p className={blockStyles.description}>
                Идеи обретают форму в разговоре.
              </p>
            </figcaption>
          </Surface>
          <Surface as="figure">
            <SquareImage
              src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-photography-moment-of-focus-square.png"
              alt="Владелец бизнеса остановился обдумать идею."
              loading="lazy"
            />
            <figcaption className="p-5">
              <p className="text-base font-semibold">
                Момент сосредоточенности
              </p>
              <p className={blockStyles.description}>
                Оставьте место для внимания.
              </p>
            </figcaption>
          </Surface>
          <Surface as="figure">
            <SquareImage
              src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-photography-work-in-motion-square.png"
              alt="Люди выполняют небольшую бизнес-задачу."
              loading="lazy"
            />
            <figcaption className="p-5">
              <p className="text-base font-semibold">Работа в движении</p>
              <p className={blockStyles.description}>
                Показывайте людей и их работу.
              </p>
            </figcaption>
          </Surface>
        </div>
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <dl className="mt-3 grid gap-3 text-xs leading-5">
            <div>
              <dt className="font-semibold">Сетка</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid gap-4 @2xl/block:grid-cols-3
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Фотокарточка</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                overflow-hidden rounded-2xl border
                border-[var(--workspace-brand-line)]
                bg-[var(--workspace-brand-surface)]
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Изображение</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                block aspect-square w-full object-cover
              </dd>
            </div>
          </dl>
        </details>
      </article>
      <article
        className={blockStyles.panel}
        data-specimen="icon-card"
        data-composes="surfaces icons"
      >
        <h3 className="text-lg leading-6 font-semibold">Карточки с иконками</h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · иконки
        </p>
        <p className={blockStyles.description}>
          Заголовок объясняет, чем полезна функция. Иконка размером 20 px
          помогает находить нужную карточку и по цвету близка к пояснению.
        </p>
        <div className="mt-6 grid gap-4 @xl/block:grid-cols-2 @3xl/block:grid-cols-4">
          {features.map(({ icon, title, description }) => (
            <div
              key={icon}
              className="min-w-0 rounded-2xl bg-[var(--workspace-brand-background)] p-5"
            >
              <Icon name={icon} size={20} className={kit.muted} />
              <h4 className="mt-4 text-base font-semibold leading-6">
                {title}
              </h4>
              <p className={blockStyles.description}>{description}</p>
            </div>
          ))}
        </div>
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <dl className="mt-3 grid gap-3 text-xs leading-5">
            <div>
              <dt className="font-semibold">Сетка</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid gap-4 @xl/block:grid-cols-2 @3xl/block:grid-cols-4
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Карточка с иконкой</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                min-w-0 rounded-2xl bg-[var(--workspace-brand-background)] p-5
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Вспомогательная иконка</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                h-5 w-5 shrink-0 {kit.muted}
              </dd>
            </div>
          </dl>
        </details>
      </article>
      <article
        className={blockStyles.panel}
        data-specimen="item-grid"
        data-composes="surfaces actions status icons"
      >
        <h3 className="text-lg leading-6 font-semibold">
          Сетка повторяющихся элементов
        </h3>
        <p className="mt-2 text-xs text-[var(--workspace-brand-muted)]">
          Состав: поверхности · действия · статус · иконки
        </p>
        <p className={blockStyles.description}>
          Кнопка создания занимает одну ячейку сетки и совпадает по высоте с
          соседними карточками. Квадратные обложки выравнивают заголовки.
        </p>
        <div className="mt-6 grid items-stretch gap-4 @2xl/block:grid-cols-3">
          <Button
            variant="secondary"
            className="h-full min-h-56 w-full flex-col gap-3 rounded-2xl border-dashed"
            onClick={() => setNotice("Выбрано создание проекта.")}
          >
            <Icon name="plus" size={16} />
            Новый проект
          </Button>
          <Surface as="article">
            <SquareImage
              src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-illustration-framework-inheritance-cool-square.png"
              alt="Новый продукт на общей основе."
              loading="lazy"
              className="block h-auto w-full"
            />
            <div className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-semibold">Обжарка кофе</h4>
                <StatusBadge status="Draft" />
              </div>
              <p className={blockStyles.description}>
                Бизнес-модель и заметки проекта
              </p>
            </div>
          </Surface>
          <Surface as="article">
            <SquareImage
              src="/workspace-assets/singlepage/generated/living-focus/singlepagestartup-illustration-coordinated-agents-cool-square.png"
              alt="Человек направляет агентов к общей задаче."
              loading="lazy"
              className="block h-auto w-full"
            />
            <div className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-semibold">Творческая студия</h4>
                <StatusBadge status="In progress" />
              </div>
              <p className={blockStyles.description}>
                Материалы и рабочие решения
              </p>
            </div>
          </Surface>
        </div>
        <details className="mt-6 border-t border-[var(--workspace-brand-line)] pt-2">
          <summary className={kit.summary}>
            Композиция и классы раскладки
          </summary>
          <dl className="mt-3 grid gap-3 text-xs leading-5">
            <div>
              <dt className="font-semibold">Сетка</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                mt-6 grid items-stretch gap-4 @2xl/block:grid-cols-3
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Создать элемент</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                Button secondary · h-full min-h-56 w-full flex-col gap-3
                rounded-2xl border-dashed
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Карточка проекта</dt>
              <dd className="mt-1 break-words text-[var(--workspace-brand-muted)]">
                overflow-hidden rounded-2xl border
                border-[var(--workspace-brand-line)]
                bg-[var(--workspace-brand-surface)]
              </dd>
            </div>
          </dl>
        </details>
      </article>
    </div>
  );
}
