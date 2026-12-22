// Run against a local test installation from apps/api with an existing seller's Subject ID.
import { createHash } from "node:crypto";
import { v5 as funnelIdFromKey } from "uuid";
import { z } from "zod";
import {
  DATABASE_HOST,
  OPEN_AI_STAGE_DECISION_MODEL,
  OPEN_AI_STAGE_TEXT_DEFAULT,
  OPEN_AI_STAGE_TEXT_SOL,
} from "@sps/shared-utils";
import { createAppAssembly } from "@sps/shared-backend-api";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Service as ProfileKnowledge } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/knowledge/sources";
import {
  serviceFunnelAssignee,
  type IFunnelStage,
} from "@sps/crm/models/funnel/sdk/model";
import type { ISaveFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import {
  prepareFrameworkConsultantKnowledge,
  prepareFrameworkConsultantSkill,
} from "./framework-consultant-knowledge";
import { campaignStages } from "./framework-campaign-stages";

interface IPreparedService {
  slug: string;
  productId: string;
  offerId: string;
  employeeId: string;
  funnelId: string;
}

interface IService {
  slug: string;
  title: [string, string];
  specialist: [string, string];
  method: string;
  skillDescription?: string;
  stageCopy?: typeof campaignStages;
  visual?: boolean;
  expertReference?: string;
}

const services: IService[] = [
  {
    slug: "business-brief",
    title: ["Бриф бизнеса", "Business brief"],
    specialist: ["Аккаунт-менеджер", "Account manager"],
    method:
      "Проверяй каждую цифру по материалу клиента. Спроси о противоречиях. Зафиксируй единицу продажи, условия и ограничения; отметь неизвестное.",
  },
  {
    slug: "offer-analysis",
    title: ["Описание предложения", "Offer analysis"],
    specialist: ["Бизнес-аналитик", "Business analyst"],
    method:
      "Отделяй известные затраты от предположений. Приведи формулу, единицу продажи и последовательность покупки.",
  },
  {
    slug: "competitor-study",
    title: ["Исследование конкурентов", "Competitor study"],
    specialist: ["Исследователь рынка", "Market researcher"],
    method:
      "Сравни по одной задаче покупателя. Подкрепи различия переданными источниками, укажи дату. При нехватке данных запроси материалы.",
  },
  {
    slug: "search-demand",
    title: ["Поисковый спрос", "Search demand"],
    specialist: ["Исследователь спроса", "Search analyst"],
    method:
      "Укажи источник, регион и период измерения. Объедини запросы по намерению, объясни связь каждой группы с предложением.",
  },
  {
    slug: "promotion-strategy",
    expertReference:
      "В методике этой мастерской эксперимент сравнивают по семи квалифицированным обращениям на канал. В отчёте отдельно указывают заявки вне целевой аудитории.",
    title: ["Стратегия продвижения", "Promotion strategy"],
    specialist: ["Маркетинговый стратег", "Marketing strategist"],
    method:
      "Начни с ограничений из брифа покупателя. Сопоставь два канала по стоимости получения квалифицированной заявки. Предложи один проверяемый эксперимент и критерий остановки.",
  },
  {
    slug: "brand-voice",
    title: ["Бренд и коммуникация", "Brand and messaging"],
    specialist: ["Стратег по коммуникации", "Communications strategist"],
    method:
      "Для каждого обещания назови основание. Дай примеры текста для одного сегмента и правила тона.",
  },
  {
    slug: "visual-identity",
    title: ["Визуальное направление", "Visual direction"],
    specialist: ["Бренд-дизайнер", "Brand designer"],
    method:
      "Покажи палитру, типографику и один пример применения к предложению клиента в одном изображении.",
    visual: true,
  },
  {
    slug: "campaign-creative",
    stageCopy: campaignStages,
    title: ["Рекламный креатив", "Campaign creative"],
    specialist: ["Дизайнер рекламы", "Campaign designer"],
    method:
      "Уточни носитель, размеры и действие аудитории. Подготовь креатив в этом формате, согласуй текст и используй предоставленные права на материалы.",
    // Design practice: Zach Stevens, https://github.com/zstvns/design-skills (collateral-design and design-principles).
    skillDescription: `Начни с места показа, аудитории и того, что зритель должен понять и сделать. Уточни недостающие данные один раз. Согласуй точный текст и используй материалы, на которые у клиента есть права. В задании на изображение обозначь роль каждого вложения: оригинал знака, фото товара, пример стиля или макет для правки.

Построй объявление вокруг одного предложения и одного действия. Реши, что увидят первым: товар в работе или заголовок. Второй элемент поддерживает первый. Выбери кадр, в котором видны существенные детали товара и действия человека. Оставь для надписей спокойное контрастное поле. Лица, руки, важные механизмы и продукт остаются открыты. Выровняй строки по общей оси. Цену поставь рядом с тем, к чему она относится. Между смысловыми группами оставь больше места, чем между строками одной группы. Сохрани поля по краям.

У заголовка, подробностей и призыва разные роли и заметно разные размеры. Сохрани утверждённую кириллицу, суммы, единицы, адрес и пунктуацию буква в букву. Умести текст за счёт композиции. Сокращения согласуй с клиентом.

Используй выбранный клиентом файл логотипа как единый знак. Выдели ему свободное однородное поле подходящего контраста. Сохрани ориентацию, пропорции, контур, цвета, прозрачность и просветы, в том числе на изображении товара. При наличии вариантов используй согласованный для этого фона. Сверь доступный результат с эталоном рядом в увеличении, затем в размере объявления на телефоне. На таком размере зритель должен различать знак, предложение и призыв.

Для правки возьми последнюю версию макета. Назови точное место и требуемую замену. Сохрани за его пределами фотографию, кадрирование, надписи и расположение элементов. Сверяй готовую версию с брифом и отмечай видимые расхождения. Подтверждай точность только после просмотра результата.`,
    visual: true,
  },
];

const by = (column: string, value: string) => ({
  params: { filters: { and: [{ column, method: "eq" as const, value }] } },
});

const briefProvider = {
  modelId: OPEN_AI_STAGE_TEXT_DEFAULT.modelId,
  reasoning: "medium",
} as const;

async function prepareServiceFunnel(
  subject: ReturnType<typeof createService>,
  productId: string,
  input: ISaveFunnel & { operationKey: string },
) {
  const { ecommerce, crm } = subject.modules;
  const scope = { storeId: input.storeId, productId };
  const links = ecommerce.storesToProductsToCrmModuleFunnels;
  const id = await links.forProduct(scope);
  const seedId = funnelIdFromKey(input.operationKey, input.storeId);
  const funnels = ecommerce.storesToCrmModuleFunnels;
  const previous = await crm.funnel.findById({ id: id ?? seedId });
  let funnel;
  if (!previous) {
    funnel = await funnels.save(input);
  } else {
    funnel = await funnels.get(input.storeId, previous.id);
    const assignee = serviceFunnelAssignee(funnel.definition);
    if (
      !assignee ||
      !(await subject.crmWorkspace.employees.employee(input.storeId, assignee))
    ) {
      throw new Error(
        `Select one employee for all stages of ${funnel.name} in the store editor.`,
      );
    }
    const stages = funnel.definition.stages;
    const template = input.definition.stages;
    const fixed = template.some((stage) => stage.invoiceAfterResult);
    // Historical installations also have a manager-published copy of the brief.
    // Recognize its two seeded prompts; leave other product selections alone.
    const knownTemplate =
      stages.length === template.length &&
      stages.every((stage, index) => stage.id === template[index].id) &&
      (funnel.id === seedId ||
        (!fixed &&
          stages.every(
            (stage, index) => stage.instruction === template[index].instruction,
          )));
    if (knownTemplate) {
      const previousWorkflow = fixed
        ? !stages.some((stage) => stage.invoiceAfterResult) &&
          stages.some(
            (stage) =>
              stage.id === "payment" &&
              stage.name === "Ожидание оплаты" &&
              !stage.instruction,
          ) &&
          stages.some(
            (stage) =>
              stage.id === "delivery" && stage.name === "Выдача оригинала",
          )
        : stages.every((stage) => !stage.decisionModelId);
      if (previousWorkflow) {
        const oldNames: Record<string, string> = {
          prepare: "Результат и правки",
          payment: "Ожидание оплаты",
          delivery: "Выдача оригинала",
        };
        const originalPreparation = stages.find(
          (stage) => stage.id === "prepare",
        );
        const revised = stages.map((stage, index) => {
          const defaults = template[index];
          const next = {
            ...stage,
            decisionModelId: stage.decisionModelId ?? defaults.decisionModelId,
          };
          if (!fixed) return next;
          if (!stage.evidenceInstruction && defaults.evidenceInstruction)
            next.evidenceInstruction = defaults.evidenceInstruction;
          if (!stage.missingDataInstruction && defaults.missingDataInstruction)
            next.missingDataInstruction = defaults.missingDataInstruction;
          if (stage.name === oldNames[stage.id]) next.name = defaults.name;
          if (stage.id === "prepare") {
            next.output = "chat";
            if (stage.output === "image") delete next.provider;
          }
          if (stage.id === "payment" || stage.id === "delivery") {
            next.output = originalPreparation?.output ?? defaults.output;
            next.provider =
              stage.provider ??
              originalPreparation?.provider ??
              (next.output === defaults.output ? defaults.provider : undefined);
            let instruction = defaults.instruction ?? "";
            const previousMethod = template.find(
              (item) => item.id === "prepare",
            )?.instruction;
            if (
              stage.id === "payment" &&
              previousMethod &&
              instruction.startsWith(previousMethod) &&
              originalPreparation?.instruction
            ) {
              instruction =
                originalPreparation.instruction +
                instruction.slice(previousMethod.length);
            }
            next.instruction =
              !stage.instruction ||
              stage.instruction ===
                "Отправь покупателю оплаченный оригинал принятой версии в этом чате."
                ? instruction
                : [stage.instruction, instruction].join(" ");
          }
          if (defaults.invoiceAfterResult) next.invoiceAfterResult = true;
          return next;
        });
        const current = funnel;
        funnel = await subject.repository.withStoreEmployeeLock(
          input.storeId,
          async () => {
            const saved = await funnels.save({
              storeId: input.storeId,
              funnelId: current.id,
              expectedRevision: current.revision,
              kind: current.kind,
              name: current.name,
              bindings: current.bindings,
              definition: { ...current.definition, stages: revised },
            });
            if (fixed) {
              const invoiceStage = saved.definition.stages.find(
                (stage) => stage.invoiceAfterResult,
              )!;
              const tasks = await funnels.taskScopes({
                storeId: input.storeId,
                funnelId: saved.id,
                primaryOnly: true,
              });
              for (const scope of tasks) {
                await crm.task.withTask(scope, async (task) => {
                  if (
                    task.status === "closed" ||
                    task.stageId !== invoiceStage.id ||
                    !task.orderId
                  )
                    return;
                  const work = await ecommerce.order.work.findByOrder(
                    task.orderId,
                  );
                  if (
                    !work ||
                    work.taskId !== task.id ||
                    work.storeId !== task.storeId ||
                    work.customerId !== task.customerId
                  ) {
                    throw new Error(
                      `Check the order linked to framework task ${task.id}.`,
                    );
                  }
                  if (work.paid) {
                    await subject.orderWork.consumePayment({
                      orderId: task.orderId,
                      eventId: work.paid.id,
                    });
                    return;
                  }
                  const draft = work.files.at(-1);
                  if (draft && !draft.invalidatedByCartEdit) {
                    await ecommerce.order.work.requestFixedResultPayment({
                      ...work,
                      fileId: draft.id,
                    });
                  }
                  await subject.customerWork.queueStageEntry(task);
                });
              }
            }
            return saved;
          },
        );
      }
    }
    const active = funnel.definition.stages.filter((stage) => !stage.archived);
    if (
      active.some((stage) => !stage.decisionModelId) ||
      (fixed && active.filter((stage) => stage.invoiceAfterResult).length !== 1)
    ) {
      throw new Error(
        `Check the Decision models and invoice stage for ${funnel.name} in the store editor.`,
      );
    }
  }
  await links.assign({ ...scope, expectedFunnelId: id, funnelId: funnel.id });
  return funnel;
}

async function prepareBriefReserve(
  subject: ReturnType<typeof createService>,
  storeId: string,
  productId: string,
  offerId: string,
) {
  const { ecommerce } = subject.modules;
  await subject.repository.withStoreEmployeeLock(storeId, async () => {
    const catalog = await ecommerce.storesToProducts.catalog.catalog(offerId);
    const key = "work_request_reserve_usd";
    const storeValues = (catalog.storeAttributes.get(storeId) ?? []).filter(
      (row) => row.key === key,
    );
    const productValues = (
      catalog.productAttributes.get(productId) ?? []
    ).filter((row) => row.key === key);
    if (storeValues.length > 1 || productValues.length > 1) {
      throw new Error(
        "Resolve the duplicate framework reserve attributes in the store editor.",
      );
    }
    const reserve = productValues[0];
    if (reserve) {
      const productLinks = (
        await ecommerce.productsToAttributes.find(by("productId", productId))
      ).filter((link) => link.attributeId === reserve.id);
      if (productLinks.length !== 1)
        throw new Error("Resolve the framework brief reserve links.");
      if (!storeValues.length) {
        await ecommerce.storesToAttributes.create({
          data: { id: productLinks[0].id, storeId, attributeId: reserve.id },
        });
      }
      await ecommerce.productsToAttributes.delete({ id: productLinks[0].id });
    }
    if (!(await ecommerce.storesToProducts.workFunding(offerId))) {
      throw new Error("Set work_request_reserve_usd on the framework store.");
    }
  });
}

async function prepareConsultant(
  subject: ReturnType<typeof createService>,
  storeId: string,
  ownerId: string,
  training?: {
    managerId: string;
    services: Parameters<
      typeof prepareFrameworkConsultantKnowledge
    >[1]["services"];
  },
) {
  const { ecommerce, crm } = subject.modules;
  const sections = [
    {
      slug: "framework-business",
      ru: "Бизнес и предложение",
      en: "Business and offer",
      services: ["business-brief", "offer-analysis"],
    },
    {
      slug: "framework-marketing",
      ru: "Исследования и продвижение",
      en: "Research and marketing",
      services: ["competitor-study", "search-demand", "promotion-strategy"],
    },
    {
      slug: "framework-brand",
      ru: "Бренд и дизайн",
      en: "Brand and design",
      services: ["brand-voice", "visual-identity", "campaign-creative"],
    },
  ];
  for (const section of sections) {
    let [category] = await ecommerce.category.find(by("slug", section.slug));
    if (!category) {
      category = await ecommerce.category.create({
        data: {
          id: funnelIdFromKey(section.slug, storeId),
          slug: section.slug,
          adminTitle: section.ru,
          title: { ru: section.ru, en: section.en },
        },
      });
    }
    for (const slug of section.services) {
      const [product] = await ecommerce.product.find(
        by("slug", "framework-" + slug),
      );
      if (!product) {
        throw new Error("Missing service: " + slug);
      }
      const relations = await ecommerce.categoriesToProducts.find(
        by("productId", product.id),
      );
      if (!relations.some((row) => row.categoryId === category.id)) {
        await ecommerce.categoriesToProducts.create({
          data: {
            id: funnelIdFromKey(product.id, category.id),
            categoryId: category.id,
            productId: product.id,
          },
        });
      }
    }
  }

  const name = "Консультант магазина";
  const employee = await subject.crmWorkspace.execute(ownerId, {
    kind: "create-employee",
    employee: {
      storeId,
      name,
      operationKey: funnelIdFromKey("framework-store-consultant", storeId),
    },
  });
  if (employee.kind !== "create-employee") {
    throw new Error("Expected the store consultant");
  }
  const skillId = await prepareFrameworkConsultantSkill(
    subject,
    ownerId,
    employee.data.profileId,
  );
  const operationKey = "framework-store-consultation";
  const previous = await crm.funnel.findById({
    id: funnelIdFromKey(operationKey, storeId),
  });
  const current = previous
    ? await ecommerce.storesToCrmModuleFunnels.current(storeId, previous.id)
    : undefined;
  const consultationTopics = [
    "Помогай выбрать услугу магазина и найти опубликованные материалы сайта. Сверяй условия заказа и цену с текущим каталогом.",
    "Для ответа об услуге используй найденную карточку знаний. Объясни, какой специалист ведёт заказ, какие материалы ему нужны и что получит покупатель.",
    "Для вопроса о блоге найди подходящую статью в знаниях, поясни её содержание и дай сохранённую ссылку. Если источника нет, скажи, что подтвердить ответ пока не удалось.",
  ];
  const consultationLimits = [
    "Если в каталоге нет подходящей услуги, скажи об этом. При постороннем запросе коротко обозначь свою роль. Отличай собственные возможности от услуг других специалистов магазина.",
    "Не выполняй заказ вместо специалиста, не пиши код, не создавай документы или изображения, не обещай сроки, цены или оформление без подтверждения клиента.",
  ];
  const defaults: ISaveFunnel = {
    operationKey,
    storeId,
    name: "Подбор услуги",
    kind: "consultation",
    bindings: {},
    definition: {
      initialStageId: "consult",
      goal: "Помочь клиенту подобрать услугу или найти материал в блоге SinglePageStartup.",
      stages: [
        {
          id: "consult",
          name: "Консультация по каталогу",
          instruction: [
            ...consultationTopics,
            "Задай один вопрос, если цель клиента неясна. Для конкретной услуги, которую клиент хочет заказать или которую ты рекомендуешь, возьми поле orderReference из каталога. Кнопки заказа появятся под ответом.",
            ...consultationLimits,
          ].join(" "),
          defaultAssigneeSubjectId: employee.data.id,
          provider: OPEN_AI_STAGE_TEXT_SOL,
          operations: ["knowledge-search"],
          output: "chat",
          actions: [
            {
              id: "service-ordered",
              name: "Услуга заказана",
              actors: ["system"],
              evidence: ["order-created"],
              outcome: "completed",
            },
          ],
        },
      ],
    },
  };
  let configuration = defaults;
  if (current) {
    const initial = defaults.definition.stages[0];
    const stages = current.definition.stages.map((stage) => {
      if (stage.id !== current.definition.initialStageId) {
        return stage;
      }
      // The manager may have edited the existing stage instructions.
      const previousRules = [
        "Задай один вопрос, если цель клиента неясна. Предложи до двух подходящих услуг по их названиям и подскажи, как выбрать их в каталоге.",
        ...consultationLimits,
      ];
      const seedPrompts = [
        [
          "Ты консультант магазина. Используй переданный актуальный каталог. Объясняй состав услуги, её результат и отличия от соседних предложений.",
          ...previousRules,
        ].join(" "),
        [...consultationTopics, ...previousRules].join(" "),
      ];
      return {
        ...stage,
        instruction: seedPrompts.includes(stage.instruction)
          ? initial.instruction
          : stage.instruction,
        provider: stage.provider ?? initial.provider,
        operations: [
          ...new Set([
            ...(stage.operations ?? []),
            "knowledge-search" as const,
          ]),
        ],
      };
    });
    configuration = {
      funnelId: current.id,
      expectedRevision: current.revision,
      storeId,
      kind: current.kind,
      name: current.name,
      bindings: current.bindings,
      definition: {
        ...current.definition,
        goal:
          current.definition.goal ===
          "Помочь клиенту подобрать услугу магазина или выяснить, что подходящей услуги нет."
            ? defaults.definition.goal
            : current.definition.goal,
        stages,
      },
    };
  }
  const funnel = await ecommerce.storesToCrmModuleFunnels.save(configuration);
  const knowledge = training
    ? await prepareFrameworkConsultantKnowledge(subject, {
        ...training,
        storeId,
        employeeId: employee.data.id,
      })
    : undefined;
  const chat =
    knowledge ??
    (await subject.crmWorkspace.employees.open(ownerId, {
      storeId,
      subjectId: employee.data.id,
    }));
  return {
    employeeId: employee.data.id,
    funnelId: funnel.id,
    skillId,
    chatId: chat.chatId,
    threadId: chat.threadId,
    knowledge,
  };
}

async function setup(
  ownerId: string,
  options: {
    briefOnly: boolean;
    consultantOnly: boolean;
    skipIndex: boolean;
    consultantManagerId?: string;
  },
) {
  const assembly = createAppAssembly();
  const subject = createService(assembly);
  const { ecommerce, social, knowledge, crm } = subject.modules;
  const slug = "framework-agent-services";
  if (!(await subject.findById({ id: ownerId })))
    throw new Error("Unknown seller Subject.");
  if (!["localhost", "127.0.0.1", "::1"].includes(DATABASE_HOST)) {
    throw new Error("Framework service fixtures require a local database.");
  }
  const [store] = await ecommerce.store.find(by("slug", slug));
  if (!store) {
    throw new Error(
      "Apply the Framework service catalog seed before preparing employees.",
    );
  }
  const catalog = await Promise.all(
    services
      .filter(
        (service) => !options.briefOnly || service.slug === "business-brief",
      )
      .map(async (service) => {
        const productSlug = "framework-" + service.slug;
        const [product] = await ecommerce.product.find(by("slug", productSlug));
        if (product?.kind !== "service")
          throw new Error("Missing service: " + productSlug);
        const offers = await ecommerce.storesToProducts.find(
          by("productId", product.id),
        );
        const offer = offers.find(
          (row) => row.storeId === store.id && !row.settings.closedForNewOrders,
        );
        if (!offer)
          throw new Error("Missing service store offer: " + productSlug);
        return { service, product, offer };
      }),
  );
  await subject.repository.withStoreEmployeeLock(store.id, async () => {
    const grants = await subject.module.subjectsToEcommerceModuleStores.find(
      by("ecommerceModuleStoreId", store.id),
    );
    const owners = grants.filter((link) => link.variant === "owner");
    if (owners.length && !owners.some((link) => link.subjectId === ownerId)) {
      throw new Error("The supplied seller does not own the service store.");
    }
    if (!owners.length) {
      await subject.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: ownerId,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
    }
  });
  const brief = catalog.find(
    ({ service }) => service.slug === "business-brief",
  );
  if (brief && !options.consultantOnly) {
    await prepareBriefReserve(
      subject,
      store.id,
      brief.product.id,
      brief.offer.id,
    );
  }
  const consultant = !options.briefOnly
    ? await prepareConsultant(
        subject,
        store.id,
        ownerId,
        !options.skipIndex
          ? {
              managerId: options.consultantManagerId ?? ownerId,
              services: catalog.map(({ service, product }) => ({
                slug: product.slug,
                title: product.title?.ru ?? service.title[0],
                specialist: service.specialist[0],
                shortDescription: product.shortDescription?.ru ?? undefined,
                description: product.description?.ru ?? undefined,
                method: service.method,
              })),
            }
          : undefined,
      )
    : undefined;
  if (options.consultantOnly) {
    return { storeId: store.id, consultant };
  }
  const records: IPreparedService[] = [];
  for (const { service, product, offer } of catalog) {
    const productSlug = product.slug;
    const created = await subject.crmWorkspace.execute(ownerId, {
      kind: "create-employee",
      employee: {
        storeId: store.id,
        name: service.specialist[0],
        operationKey: createHash("sha256")
          .update(productSlug)
          .digest("hex")
          .slice(0, 32)
          .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-5$3-8$4-$5"),
      },
    });
    if (created.kind !== "create-employee")
      throw new Error("Expected a store employee.");
    const employee = created.data;
    let [skill] = await social.skill.find(by("slug", productSlug));
    if (!skill)
      skill = await social.skill.create({
        data: {
          slug: productSlug,
          title: service.title[0],
          description: service.skillDescription ?? service.method,
        },
      });
    const skills = await social.profilesToSkills.find(
      by("profileId", employee.profileId),
    );
    if (!skills.some((row) => row.skillId === skill.id))
      await social.profilesToSkills.create({
        data: { profileId: employee.profileId, skillId: skill.id },
      });
    let source = await knowledge.source.upsertSourceBySlug(
      {
        slug: productSlug + "-expert-reference",
        title: service.specialist[0],
        content: service.expertReference ?? service.method,
        variant: "default",
      },
      true,
    );
    if (service.expertReference && source.content === service.method) {
      const updated = await knowledge.source.updateSource({
        sourceId: source.id,
        content: service.expertReference,
        expectedContentHash: source.contentHash!,
      });
      if (!updated)
        throw new Error("The expert reference changed during setup.");
      source = updated;
    }
    const references =
      await social.profilesToKnowledgeModuleSources.findWithScopes(
        by("profileId", employee.profileId),
      );
    if (!references.some((row) => row.knowledgeModuleSourceId === source.id))
      await social.profilesToKnowledgeModuleSources.create({
        data: {
          profileId: employee.profileId,
          knowledgeModuleSourceId: source.id,
          variant: "default",
        },
      });
    if (!options.skipIndex && source.indexedContentHash !== source.contentHash)
      await new ProfileKnowledge(subject).index(source.id);
    const employeeStage = {
      decisionModelId: OPEN_AI_STAGE_DECISION_MODEL,
      defaultAssigneeSubjectId: employee.id,
    };
    const isBrief = service.slug === "business-brief";
    const payout = await subject.workPayment.agentPayoutOptions(
      store.id,
      employee.id,
    );
    if (payout && (payout.wallets.length === 0 || payout.selectedWalletId)) {
      await subject.crmWorkspace.execute(ownerId, {
        kind: "set-employee-work-wallet",
        employee: {
          storeId: store.id,
          subjectId: employee.id,
          walletId: payout.selectedWalletId,
        },
      });
    }
    const collaborativeStage: IFunnelStage = {
      id: "work",
      name: "Работа с экспертом",
      ...employeeStage,
      provider: briefProvider,
      operations: ["knowledge-search"],
      instruction: [
        service.method,
        "Работай над задачей в чате. Если данных достаточно для части работы, покажи её и уточни то, что ещё нужно. Учитывай предыдущие ответы и правки клиента. По просьбе клиента прикрепи рабочий документ и укажи в нём открытые вопросы.",
      ].join(" "),
      evidenceInstruction:
        "Клиент прямо просит завершить работу в последнем сообщении и не просит внести правки.",
      output: service.visual ? "image" : "pdf",
      actions: [],
    };
    const preparationInstruction =
      "Согласуй с клиентом содержание черновика и материалы для его подготовки. Перечисли только детали, которые ещё требуют согласования, и предложи приступить к изготовлению.";
    const preparationEvidence =
      "Для изготовления черновика достаточно исходных данных. Клиент подтвердил предложенный вариант или попросил начать. Если он просит что-то уточнить или изменить перед началом, продолжи согласование. Готовый файл для этого перехода не требуется.";
    const termsStage: IFunnelStage = {
      id: "terms",
      name: "Согласование условий",
      ...employeeStage,
      output: "chat",
      provider: briefProvider,
      instruction:
        "Уточни, какой бриф нужен клиенту. Если клиент спрашивает о цене, объясни условия его заказа. Если он уже описал задачу или попросил начать, передай её эксперту.",
      evidenceInstruction:
        "Клиент описал задачу, попросил начать работу или согласился перейти к подготовке брифа.",
      missingDataInstruction:
        "Ответь на вопрос клиента. Если задача пока не ясна, спроси, какой результат ему нужен.",
      waiting: {
        expectedEvent: "message",
        reminderSeconds: [],
        completionEvidence: [],
      },
      actions: [],
    };
    const funnelInput = {
      operationKey: isBrief ? productSlug + "-metered-usd" : productSlug,
      storeId: store.id,
      name: service.title[0],
      kind: "individual-service",
      definition: {
        initialStageId: isBrief ? termsStage.id : "intake",
        stages: isBrief
          ? [termsStage, collaborativeStage]
          : [
              {
                id: "intake",
                name: "Уточнение задачи",
                ...employeeStage,
                instruction:
                  "Выясни вводные и согласуй результат с клиентом. " +
                  service.method,
                evidenceInstruction:
                  "Клиент описал задачу и согласовал, какой результат ожидает.",
                ...service.stageCopy?.intake,
                actions: [],
              },
              {
                id: "prepare",
                name: "Подготовка материалов",
                ...employeeStage,
                output: "chat",
                instruction: preparationInstruction,
                evidenceInstruction: preparationEvidence,
                ...service.stageCopy?.prepare,
                actions: [],
              },
              {
                id: "payment",
                name: "Черновик и оплата",
                ...employeeStage,
                instruction:
                  service.method +
                  " Подготовь черновой файл и отправь его клиенту со счётом.",
                output: service.visual ? "image" : "pdf",
                invoiceAfterResult: true,
                evidenceInstruction: "Счёт за заказ оплачен.",
                missingDataInstruction:
                  "Если клиент спрашивает об оплате, ответь и напомни о выставленном счёте.",
                ...service.stageCopy?.payment,
                actions: [],
              },
              {
                id: "delivery",
                name: "Согласование результата",
                ...employeeStage,
                output: service.visual ? "image" : "pdf",
                instruction:
                  "Отправь оплаченный файл в чат заказа. По замечаниям клиента внеси правки и отправь обновлённый файл.",
                evidenceInstruction:
                  "Клиент подтвердил, что всё в порядке, и не просит правок.",
                ...service.stageCopy?.delivery,
                actions: [],
              },
            ],
      },
    } satisfies ISaveFunnel;
    const funnel = await prepareServiceFunnel(subject, product.id, funnelInput);
    records.push({
      slug: product.slug,
      productId: product.id,
      offerId: offer.id,
      employeeId: serviceFunnelAssignee(funnel.definition)!,
      funnelId: funnel.id,
    });
  }
  return { storeId: store.id, consultant, services: records };
}

const ownerId = process.argv[2];
if (!ownerId)
  throw new Error(
    "Usage: bun --tsconfig-override ./tsconfig.json --env-file=.env ../../tools/testing/framework-agent-services.ts SELLER_SUBJECT_ID [--brief-only | --consultant-only] [--consultant-manager=MANAGER_SUBJECT_ID] [--skip-index] (from apps/api)",
  );
const flags = process.argv.slice(3);
const managerFlag = "--consultant-manager";
const managerOption = flags.find(
  (flag) => flag === managerFlag || flag.startsWith(`${managerFlag}=`),
);
const consultantManagerId = managerOption
  ? z.uuid().parse(managerOption.slice(managerFlag.length + 1))
  : undefined;
if (
  consultantManagerId &&
  (flags.includes("--brief-only") || flags.includes("--skip-index"))
) {
  throw new Error(
    "Consultant training requires consultant setup and indexing.",
  );
}
console.log(
  JSON.stringify(
    await setup(ownerId, {
      briefOnly: flags.includes("--brief-only"),
      consultantOnly: flags.includes("--consultant-only"),
      skipIndex: flags.includes("--skip-index"),
      consultantManagerId,
    }),
    null,
    2,
  ),
);
process.exit(0);
