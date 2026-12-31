import type { Meta, StoryObj } from "@storybook/react-vite";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { Component as Layout } from "../../../layout";
import { Component as RbacModuleSubject } from "../../../../rbac/subject";
import { Component as SocialModuleWidget } from "../../../../social/widget";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { resolveFrameworkLink } from "../framework/navigation";

const aboutSections = [
  {
    id: "features",
    title: "Общие функции. Ваша бизнес-логика.",
    description:
      "Используйте готовые модули вместе и добавляйте правила своего продукта.",
    items: [
      {
        id: "features-1",
        title: "Аккаунты и доступ",
        description:
          "Регистрация и операции аккаунта используют общие правила владения ресурсами.",
      },
      {
        id: "features-2",
        title: "Каталог, корзина и платежи",
        description:
          "Товары, заказы, валюты и платежные интеграции составляют общий сценарий покупки.",
      },
      {
        id: "features-3",
        title: "Контент и сборка страниц",
        description:
          "Blog и Website Builder хранят записи контента и блоки для их отображения.",
      },
    ],
  },
  {
    id: "architecture",
    title: "Как устроен фреймворк",
    description:
      "Эти паттерны используются в работающих примерах Framework и описаны в статьях блога.",
    items: [
      {
        id: "architecture-1",
        title: "Модули владеют своими данными",
        description:
          "У модели есть собственные service и repository. Верхние модули используют возможности нижних через явные связи.",
      },
      {
        id: "architecture-2",
        title: "Server и client readers в Next.js",
        description:
          "SDK readers загружают записи. Представления получают типизированные данные, а действия в браузере остаются в клиентских компонентах.",
      },
      {
        id: "architecture-3",
        title: "Слои API на Hono",
        description:
          "Контроллеры собирают роуты и middleware, сервисы выполняют операции, repository читают и записывают данные.",
      },
      {
        id: "architecture-4",
        title: "Доступ проверяется для ресурса",
        description:
          "Операции Subject проверяют текущий аккаунт и владение перед возвратом приватных записей.",
      },
      {
        id: "architecture-5",
        title: "Общий кеш и realtime",
        description:
          "Результаты SDK хранятся в React Query. Изменения базы инвалидируют зависимые запросы через общий механизм consistency.",
      },
      {
        id: "architecture-6",
        title: "Функциональные и визуальные Widgets",
        description:
          "Доменные Widgets отвечают за запросы, формы и мутации. Website Builder хранит тексты, изображения и компоновку.",
      },
    ],
  },
  {
    id: "setup",
    title: "Начните с локального проекта",
    description:
      "Для локального запуска нужны Node.js, npm, Bun и Docker. Команды установки и требования описаны в README репозитория.",
    items: [
      {
        id: "setup-1",
        title: "Откройте проект",
        description:
          "Клонируйте репозиторий и откройте его в редакторе или кодинг-агенте. Прочитайте AGENTS.md и README текущей версии.",
      },
      {
        id: "setup-2",
        title: "Запустите локально",
        description:
          "Установите зависимости, запустите PostgreSQL и Redis скриптом настройки, затем API и Host.",
      },
      {
        id: "setup-3",
        title: "Добавьте свои правила",
        description:
          "Опишите конкретное бизнес-изменение, проверьте результат и сохраните рабочими сценарии аккаунта и оплаты.",
      },
    ],
  },
];

function AboutPage() {
  return (
    <>
      <WebsiteBuilderModuleWidget
        variant="content-hero"
        appearance="editorial"
        feature={{ label: "Code Framework · бесплатный код" }}
        title="Создайте свой продукт на SinglePageStartup"
        description="Во фреймворке уже есть регистрация, корзина и платежи. Добавьте свои бизнес-правила во фронтенд на Next.js и API на Hono. Код и документация бесплатны."
        mediaAlt="Обсуждение проекта за ноутбуком"
        actions={
          <>
            <a
              className={styles.primary}
              href="https://github.com/singlepagestartup/singlepagestartup"
              target="_blank"
              rel="noreferrer"
            >
              Открыть репозиторий
            </a>
            <a className={styles.secondary} {...link("/")}>
              Изучить фреймворк
            </a>
          </>
        }
      />
      {aboutSections.map((section) => (
        <WebsiteBuilderModuleWidget
          variant="content-definition-grid"
          key={section.id}
          id={section.id}
          title={section.title}
          description={section.description}
          items={section.items}
          columns={3}
          appearance="cards"
          className="gap-4"
        />
      ))}
      <WebsiteBuilderModuleWidget
        variant="content-collection"
        spacing="page"
        title="Изучите работающие примеры"
        description="Изучите карточки товаров, формы и сборку страниц во фреймворке. В блоге можно прочитать, как они устроены."
      >
        <div className="flex flex-wrap gap-3">
          <a className={styles.secondary} {...link("/")}>
            Изучить фреймворк
          </a>
          <a className={styles.secondary} {...link("/blog")}>
            Читать статьи об устройстве проекта
          </a>
          <a className={styles.primary} {...link("/framework/services")}>
            Услуги
          </a>
        </div>
      </WebsiteBuilderModuleWidget>
    </>
  );
}

function link(path: string) {
  const result = resolveFrameworkLink(path);
  return typeof result === "string" ? { href: result } : result;
}

function AuthorsPage() {
  return (
    <SocialModuleWidget variant="author-list-default" language="ru" empty>
      <nav
        aria-label="Страницы списка авторов"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <span
          className="text-sm text-muted-foreground"
          aria-label="Страница 1 из 1, авторов нет"
        >
          1 / 1 · 0
        </span>
        <div className="flex gap-2">
          <button type="button" className={styles.secondary} disabled>
            Назад
          </button>
          <button type="button" className={styles.secondary} disabled>
            Далее
          </button>
        </div>
      </nav>
    </SocialModuleWidget>
  );
}

function ArticlePage() {
  return (
    <WebsiteBuilderModuleWidget
      variant="content-form"
      title="Создать статью"
      description="Делитесь устройством кода и своими проектами с сообществом SPS. Статья публикуется от вашего текущего социального профиля."
    >
      <RbacModuleSubject
        variant="me-blog-module-article-create-default"
        language="ru"
        signedIn
        secondaryAction={
          <a className={styles.secondary} {...link("/blog")}>
            В блог
          </a>
        }
      />
    </WebsiteBuilderModuleWidget>
  );
}

function InformationPage({ materials }: { materials: boolean }) {
  return (
    <section
      className={
        materials
          ? "mx-auto w-full max-w-3xl p-5 sm:p-12"
          : "mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 sm:py-12"
      }
    >
      <div className="rounded-3xl bg-default p-6 text-default-foreground sm:p-12">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          {materials
            ? "Обработка и хранение материалов"
            : "Страница не найдена"}
        </h1>
        {materials && (
          <div className="mt-5 space-y-4 text-base leading-6 text-default-muted-foreground">
            <p>
              Сервис и загруженные материалы размещены на сервере Contabo в
              Амстердаме. Оригиналы и подготовленные для поиска представления
              хранятся в собственном хранилище сервиса и PostgreSQL. Расширение
              pgvector хранит векторы для поиска подходящих фрагментов.
            </p>
            <p>
              Текст документов передаётся в OpenRouter для подготовки поисковых
              представлений. Найденные фрагменты также передаются через
              OpenRouter как контекст для ответа ИИ. Эти запросы обрабатываются
              по условиям выбранного провайдера. При загрузке файла его текст
              может покидать сервис.
            </p>
            <p>
              Удаление аккаунта удаляет аккаунт и доступные сервису активные
              данные проектов. Резервные копии Contabo могут храниться до шести
              месяцев после удаления. Сервис не может сократить этот срок.
            </p>
            <p>
              Эта информация доступна до регистрации и загрузки файлов, а также
              рядом с удалением аккаунта в настройках.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

const devPath = "/.well-known/appspecific/com.chrome.devtools.json";
const pages = {
  "/about": <AboutPage />,
  "/authors": <AuthorsPage />,
  "/blog/new": <ArticlePage />,
  "/materials-processing": <InformationPage materials />,
  "/404": <InformationPage materials={false} />,
  [devPath]: null,
};
function PublicPage({ path }: { path: keyof typeof pages }) {
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant="public-pages"
      lang="ru"
    >
      <Layout
        variant="website"
        activeHref={path === "/blog/new" ? "/blog" : path}
        signedIn={path !== "/authors" && path !== devPath}
        language="ru"
        footer={path === "/materials-processing" ? "compact" : "default"}
      >
        <div
          key={path}
          data-ds-page="host.page.public-pages"
          data-ds-route={path}
          className="@container min-h-screen min-w-0 [overflow-wrap:anywhere]"
        >
          {pages[path]}
        </div>
      </Layout>
    </div>
  );
}

const meta = {
  id: "modules-host-models-page-singlepage-public-pages",
  title: "Modules/Host/Page/Singlepage/public-pages",
  component: PublicPage,
  parameters: { layout: "fullscreen" },
  argTypes: { path: { control: "select", options: Object.keys(pages) } },
} satisfies Meta<typeof PublicPage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const About: Story = { name: "О проекте", args: { path: "/about" } };
export const Authors: Story = { name: "Авторы", args: { path: "/authors" } };
export const NewArticle: Story = {
  name: "Создать статью",
  args: { path: "/blog/new" },
};
export const Materials: Story = {
  name: "Обработка и хранение материалов",
  args: { path: "/materials-processing" },
};
export const NotFound: Story = {
  name: "Страница не найдена",
  args: { path: "/404" },
};
export const DevTools: Story = {
  name: "Chrome DevTools",
  args: { path: devPath },
};
