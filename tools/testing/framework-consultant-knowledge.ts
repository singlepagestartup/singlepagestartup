import { signJwt, storeEmployeeSkillSlug } from "@sps/backend-utils";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import type { Service as Subject } from "@sps/rbac/models/subject/backend/app/api/src/lib/service";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { API_SERVICE_URL, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { v5 as idFromKey } from "uuid";

interface IServiceReference {
  slug: string;
  title: string;
  specialist: string;
  shortDescription?: string;
  description?: string;
  method: string;
}

interface IKnowledgeNote {
  key: string;
  content: string;
  marker: string;
}

const consultationSkillDescription = [
  "Выясни, с какой задачей пришёл клиент. По актуальному каталогу предложи одну или две услуги и объясни, что сделает специалист, какие сведения нужны и какой результат получит клиент.",
  "Если вопрос о модулях SinglePageStartup, подбери статью из найденных материалов. Назови полезный раздел и дай точную ссылку, если она есть в источнике. Условия заказа бери из текущего каталога.",
];

const skill = {
  slug: "catalog-consultation",
  title: "Подбор услуги и статьи SinglePageStartup",
  description: [
    ...consultationSkillDescription,
    "Чтобы добавить кнопку заказа под ответом, возьми поле orderReference у услуги, которую клиент хочет заказать или которую ты рекомендуешь ему.",
  ].join(" "),
};

// Public articles listed in the Russian sitemap and checked as a guest.
// The descriptions summarize the public part of each article.
const blogArticles = [
  [
    "building-and-revalidating-sps-with-safe-content-cutovers",
    "Публикация изменений: сборка, кеши и сохранённые связи",
    "Проверьте сборку Host с реальными записями API и проследите, на какие компоненты указывают сохранённые связи. При устаревших данных определите, какой кеш возвращает старый ответ. Отправляйте события обновления после фиксации записи, чтобы читатели получили новый результат.",
  ],
  [
    "framework-agent",
    "Передайте повторяющиеся действия фоновым задачам",
    "Модуль Agent запускает настроенные операции по расписанию или событию. Например, он может запускать сценарий ежедневной сводки заявок или обработку нового сообщения. Сами действия, данные и подключения настраиваются в проекте.",
  ],
  [
    "framework-analytic",
    "Соберите нужные бизнесу числа в своём проекте",
    "Analytic хранит числовые показатели и показывает их в интерфейсе проекта. Например, школа может вывести количество заявок и заказов за неделю. Для каждого показателя настраиваются источник, расчёт и обновление. Сбор посещений подключается отдельно.",
  ],
  [
    "framework-billing",
    "Принимайте оплату и проверяйте её результат",
    "Billing сохраняет сумму, валюту и состояние платежа. Проект получает результат от подключённого платёжного сервиса и может выдать доступ либо обновить заказ после подтверждения. Способы оплаты зависят от провайдера, а правила подписки и возвратов — от конкретного продукта.",
  ],
  [
    "framework-blog",
    "Покажите свой опыт в статьях",
    "В Blog у каждой статьи есть свой адрес. Публикации можно распределять по категориям, связывать с профилем автора и прикреплять к предложению из каталога. Например, статья о портретном свете может вести на практическое занятие. Для обсуждений и платного доступа настраиваются отдельные сценарии.",
  ],
  [
    "framework-broadcast",
    "Показывайте изменения, пока человек работает на сайте",
    "Broadcast сообщает открытому интерфейсу о новом сообщении, заявке или смене статуса. После сигнала интерфейс перечитывает данные с правами текущего аккаунта. Обновление настраивается для конкретного экрана, а отправка письма относится к уведомлениям.",
  ],
  [
    "framework-crm",
    "Получайте заявки с теми деталями, которые нужны для работы",
    "Форма CRM собирает контакты и сведения о запросе в одной заявке. Поля и варианты ответа можно подобрать под услугу, а длинный опрос разделить на шаги. Заявка хранится в проекте для дальнейшей работы команды.",
  ],
  [
    "framework-ecommerce",
    "Превратите предложение в каталог, который можно заказать",
    "Карточки Ecommerce объясняют, что покупает клиент, и показывают характеристики и цену. Категории помогают сравнивать предложения, корзина собирает выбор, заказ фиксирует состав покупки. Подтверждение платежа и выдача результата зависят от настроек продукта.",
  ],
  [
    "framework-file-storage",
    "Храните изображения и документы для своего проекта",
    "File Storage хранит фотографии, обложки, видео и документы. Один загруженный файл можно связать со страницей, статьёй и карточкой предложения. Статья показывает это на примере фотографий преподавателей и PDF с заданиями.",
  ],
  [
    "framework-host",
    "Дайте каждому разделу сайта своё место",
    "Host собирает главную, каталог, статьи и кабинет в один сайт. У нужной страницы есть собственный адрес и набор разделов. Общие элементы, например шапку и подвал, можно повторять на нескольких страницах.",
  ],
  [
    "framework-knowledge",
    "Пусть ИИ отвечает с учётом ваших материалов",
    "В Knowledge можно хранить программу курса, описание услуг, инструкции и заметки. Помощник ищет в доступных ему источниках фрагменты, подходящие к вопросу. Можно передавать текст, PDF, изображения, аудио и видео. Исправленные материалы участвуют в следующих ответах после обработки.",
  ],
  [
    "framework-notification",
    "Сообщайте клиентам о событиях в вашем проекте",
    "Notification связывает событие заявки или заказа с сообщением адресату. В шаблон подставляются данные события. В проекте настраивают получателя и способ доставки, например для подтверждения заявки клиенту или нового запроса команде.",
  ],
  [
    "framework-private-content-audit",
    "Закрытые материалы: доступ после оплаты и проверки на сервере",
    "Публичная часть статьи объясняет, как пометить защищённый блок и связать его с подходящей подпиской. Перед выдачей записей и файлов сервер проверяет действующий оплаченный период и права читателя. Публичный текст статьи остаётся доступным гостям.",
  ],
  [
    "framework-rbac",
    "У каждого клиента — свой кабинет",
    "RBAC определяет, кто вошёл и какие ресурсы ему доступны. На сайте школы программа может быть публичной, уроки — открываться оплатившему ученику, а заказы — сотрудникам. В личном кабинете клиент возвращается к своим покупкам, сообщениям и материалам.",
  ],
  [
    "framework-social",
    "Объедините клиентов вокруг вашего проекта",
    "Social даёт проекту профили участников, чаты и темы переписки. Статья показывает три сценария на общей основе: сообщество, платформа экспертов и чат с ИИ. Человек может перейти от профиля автора к разговору с ним по конкретной теме.",
  ],
  [
    "framework-startup",
    "Добавляйте разделы с содержимым вашего бизнеса",
    "В Startup можно хранить содержимое, характерное для конкретного проекта. Например, материал страницы запуска школы, условия первого потока или сезонное предложение можно оформить и редактировать в собственных блоках.",
  ],
  [
    "framework-website-builder",
    "Соберите страницу из блоков под своё предложение",
    "Website Builder хранит тексты, изображения и кнопки отдельно от варианта оформления. Страницу можно собрать из обложки, описания, программы и действия. Наполнение меняется под курс, консультацию или товар, а подходящий блок можно использовать на нескольких страницах.",
  ],
  [
    "hono-api-layers-di-and-owned-middleware",
    "Hono в SPS: путь запроса от API до базы данных",
    "Контроллер Hono принимает HTTP-запрос и вызывает операцию. Сервис выполняет правила модели, а репозиторий отвечает за запрос к базе. Модуль подключает эти слои через Inversify. Статья показывает, где располагаются проверки доступа, фильтры и middleware.",
  ],
  [
    "nextjs-server-client-readers-and-widget-slots",
    "Next.js в SPS: загрузка данных и компоненты страницы",
    "Компонент чтения получает запись через SDK, а компонент отображения принимает готовые данные. Чтобы сохранённая запись выбрала нужный вариант, его регистрируют в своём слое и добавляют в публичный тип. Связанные виджеты передают готовые элементы через JSX-слоты.",
  ],
  [
    "nx-bun-docker-and-generated-migrations",
    "Запуск SPS: Nx, Bun, Docker и миграции",
    "API на Bun и Host на Next.js запускаются отдельными командами. PostgreSQL и Redis работают через Docker Compose. Скрипт up.sh подготавливает окружение и применяет миграции, а изменения схемы генерируются командой того модуля, которому принадлежит таблица.",
  ],
  [
    "react-query-realtime-and-principal-scopes",
    "React Query в SPS: изменения и актуальность данных",
    "Результаты запросов SDK живут в React Query. Ключ учитывает запрос, адрес API и текущего пользователя. После изменения данных кеш можно обновить сразу, а событие realtime позволяет перечитать данные в другом браузере. Состояние формы остаётся в компоненте.",
  ],
] as const;

export async function prepareFrameworkConsultantSkill(
  subject: Subject,
  actorId: string,
  profileId: string,
) {
  const { social } = subject.modules;
  return subject.repository.withSubjectLock(
    { subjectId: actorId },
    async () => {
      const slug = storeEmployeeSkillSlug(profileId, skill.slug);
      const id = idFromKey(skill.slug, profileId);
      const seeded = await social.skill.findById({ id });
      const [current] = await social.skill.find(criteria("slug", slug));
      const saved =
        seeded ??
        current ??
        (await social.skill.create({ data: { ...skill, id, slug } }));
      if (saved.description === consultationSkillDescription.join(" ")) {
        await social.skill.update({
          id: saved.id,
          data: { description: skill.description },
        });
      }
      const links = await social.profilesToSkills.linkedSkills(profileId, [
        saved.id,
      ]);
      if (!links.length) {
        await social.profilesToSkills.create({
          data: { profileId, skillId: saved.id },
        });
      }
      return saved.id;
    },
  );
}

export async function prepareFrameworkConsultantKnowledge(
  subject: Subject,
  input: {
    managerId: string;
    storeId: string;
    employeeId: string;
    services: IServiceReference[];
  },
) {
  const apiUrl = new URL(API_SERVICE_URL);
  const secret = RBAC_JWT_SECRET;
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(apiUrl.hostname) ||
    !secret ||
    !(await subject.storeEmployees.canManage(input.managerId, input.storeId))
  ) {
    throw new Error(
      "Consultant training requires a local API and an authorized store employee manager.",
    );
  }
  const principal = async () => {
    const token = await signJwt(
      { subjectId: input.managerId, type: "access", lifetimeInSeconds: 120 },
      secret,
    );
    return {
      id: input.managerId,
      options: { headers: { Authorization: `Bearer ${token}` } },
    };
  };
  const scope = { storeId: input.storeId, subjectId: input.employeeId };
  const opened =
    await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen(
      {
        ...(await principal()),
        params: undefined,
        data: scope,
      },
    );
  const { training } =
    await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdEmployeeFindById({
      ...(await principal()),
      ecommerceModuleStoreId: scope.storeId,
      employeeSubjectId: scope.subjectId,
    });
  if (
    opened.kind !== "open-employee-chat" ||
    !training ||
    training.chatId !== opened.data.chatId
  ) {
    throw new Error("The administrator's consultant chat is unavailable.");
  }

  const productNotes: IKnowledgeNote[] = input.services.map((service) => {
    const marker = `Источник: карточка каталога ${service.slug} и описание работы специалиста в магазине Framework.`;
    return {
      key: service.slug,
      marker,
      content: [
        service.title,
        `Специалист: ${service.specialist}.`,
        service.shortDescription && `Результат: ${service.shortDescription}.`,
        service.description,
        `Подход специалиста: ${service.method}`,
        marker,
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
  });
  const articleNotes: IKnowledgeNote[] = blogArticles.map(
    ([slug, title, text]) => {
      const marker = `Статья в блоге SinglePageStartup: https://singlepagestartup.com/ru/blog/articles/${slug}`;
      return {
        key: `blog-${slug}`,
        marker,
        content: `${title}\n\n${text}\n\n${marker}`,
      };
    },
  );
  const addedSources = await subject.repository.withStoreEmployeeLock(
    input.employeeId,
    async () => {
      const existing = await learnedSourceMarkers(
        subject,
        training.profileId,
        input.storeId,
      );
      const pending = [...productNotes, ...articleNotes].filter(
        ({ marker }) => !existing.has(marker),
      );
      for (const { key, content } of pending) {
        await rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate(
          {
            ...(await principal()),
            socialModuleProfileId: training.actorProfile.id,
            socialModuleChatId: training.chatId,
            socialModuleThreadId: training.threadId,
            data: {
              description: `Запомни: ${content}`,
              sourceSystemId: idFromKey(key, training.chatId),
            },
          },
        );
      }
      return pending.length;
    },
  );
  return {
    chatId: training.chatId,
    threadId: training.threadId,
    profileId: training.profileId,
    productSources: productNotes.length,
    articleSources: articleNotes.length,
    addedSources,
  };
}

async function learnedSourceMarkers(
  subject: Subject,
  profileId: string,
  storeId: string,
) {
  const { social, knowledge } = subject.modules;
  const links = await social.profilesToKnowledgeModuleSources.findWithScopes(
    criteria("profileId", profileId),
  );
  const ids = links
    .filter(
      (link) =>
        link.variant === "default" &&
        (!link.storeId || link.storeId === storeId) &&
        !link.projectId &&
        !link.offerId,
    )
    .map(({ knowledgeModuleSourceId }) => knowledgeModuleSourceId);
  if (!ids.length) {
    return new Set<string>();
  }
  const [sources, origins] = await Promise.all([
    knowledge.source.findSourcesByIds(ids),
    social.messagesToKnowledgeModuleSources.find({
      params: {
        filters: {
          and: [
            { column: "kind", method: "eq", value: "origin" },
            {
              column: "knowledgeModuleSourceId",
              method: "inArray",
              value: ids,
            },
          ],
        },
      },
    }),
  ]);
  const slugs = new Map(
    sources
      .filter(({ variant }) => variant === "default")
      .map(({ id, slug }) => [id, slug]),
  );
  const prefix = STORE_EMPLOYEE_TRAINING_KEY_PREFIX.replace(/:$/, "-");
  const messageIds = origins
    .filter(
      ({ messageId, knowledgeModuleSourceId }) =>
        slugs.get(knowledgeModuleSourceId) === prefix + messageId,
    )
    .map(({ messageId }) => messageId);
  if (!messageIds.length) {
    return new Set<string>();
  }
  // The original staff message identifies the note even after its source is edited.
  const messages = await social.message.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: messageIds }],
      },
    },
  });
  return new Set(
    messages.flatMap(({ description, sourceSystemId }) => {
      const marker = description?.split("\n").at(-1);
      return marker &&
        sourceSystemId?.startsWith(STORE_EMPLOYEE_TRAINING_KEY_PREFIX)
        ? [marker]
        : [];
    }),
  );
}

function criteria(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}
