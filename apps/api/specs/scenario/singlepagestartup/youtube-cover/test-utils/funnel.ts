import { randomUUID } from "node:crypto";
import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import { route as storesToProductsToAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import type { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Service as PersonalSources } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/profile/knowledge/personal";
import {
  OPEN_AI_IMAGE_WORK_DEFAULT,
  OPEN_AI_STAGE_DECISION_MODEL,
  OPEN_AI_STAGE_TEXT_DEFAULT,
} from "@sps/shared-utils";

type Subject = ReturnType<typeof createService>;

interface ICoverFunnelInput {
  ownerId: string;
  customerId: string;
  storeId: string;
  rubId: string;
}

export async function createCoverStore(subject: Subject, ownerId: string) {
  const store = await subject.modules.ecommerce.store.create({
    data: {
      variant: "primary",
      slug: `cover-studio-${randomUUID()}`,
      title: { ru: "Студия обложек", en: "Cover Studio" },
    },
  });
  await subject.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: ownerId,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  return { id: store.id, slug: store.slug };
}

export function coverStages(employeeId: string): IFunnelStage[] {
  const chat = {
    defaultAssigneeSubjectId: employeeId,
    decisionModelId: OPEN_AI_STAGE_DECISION_MODEL,
    provider: OPEN_AI_STAGE_TEXT_DEFAULT,
    output: "chat" as const,
    actions: [],
  };
  return [
    {
      ...chat,
      id: "intake",
      name: "Сюжет ролика",
      operations: ["knowledge-search"],
      instruction:
        "Спроси, какой сюжет ролика показать на обложке YouTube. Задай только этот вопрос.",
      evidenceInstruction: "Заказчик описал сюжет ролика.",
    },
    {
      ...chat,
      id: "font",
      name: "Шрифт",
      instruction:
        "Уточни только шрифт надписи на обложке YouTube. Спроси, какой стиль шрифта предпочитает заказчик.",
      evidenceInstruction:
        "Заказчик выбрал шрифт или доверил его выбор дизайнеру.",
    },
    {
      ...chat,
      id: "headline",
      name: "Надпись",
      instruction: "Спроси только точный текст для обложки YouTube.",
      evidenceInstruction:
        "Заказчик указал точный текст надписи или попросил обойтись без текста.",
    },
    {
      ...chat,
      id: "character",
      name: "Персонаж",
      operations: ["knowledge-search"],
      instruction:
        "Уточни, кого показать на обложке YouTube. Учти правила из материалов заказчика. Пока задай только вопрос о персонаже.",
      evidenceInstruction:
        "Заказчик описал персонажа или явно отказался от него.",
    },
    {
      ...chat,
      id: "concepts",
      name: "Выбор композиции",
      operations: ["knowledge-search"],
      instruction:
        "Сопоставь задачу с бизнесом и правилами из базы знаний заказчика. Предложи три пронумерованные идеи обложки YouTube. Для каждой опиши фон, положение человека и надписи и объясни, как композиция работает для целевой аудитории. Попроси выбрать один вариант.",
      evidenceInstruction:
        "Заказчик выбрал один из трёх предложенных вариантов.",
    },
    {
      ...chat,
      id: "draft",
      name: "Черновик и согласование",
      provider: { modelId: OPEN_AI_IMAGE_WORK_DEFAULT },
      output: "image",
      operations: ["knowledge-search"],
      instruction:
        "Создай обложку YouTube 16:9 по выбранной композиции. Сохрани надпись дословно и учти правила из базы знаний заказчика. Покажи черновик и попроси согласовать его или прислать правки.",
      missingDataInstruction:
        "Внеси правки в последний черновик, сохрани остальные детали, покажи новую версию и дождись согласования.",
      evidenceInstruction:
        "Заказчик явно одобрил последнюю показанную версию без новых правок. Просьба изменить обложку требует новой версии и повторного согласования.",
    },
    {
      ...chat,
      id: "payment",
      name: "Оплата принятой обложки",
      invoiceAfterResult: true,
      instruction:
        "Предложи оплатить согласованную обложку. После подтверждения оплаты сообщи, что оригинал доступен в чате.",
    },
  ];
}

export async function prepareCoverFunnel(
  subject: Subject,
  { ownerId, customerId, storeId, rubId }: ICoverFunnelInput,
) {
  const { ecommerce, social } = subject.modules;
  const created =
    await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(ownerId, {
      storeId,
      name: "Дизайнер обложек",
      operationKey: randomUUID(),
    });
  if (created.kind !== "create-employee") throw new Error("Missing designer");
  const { id: employeeId, profileId } = created.data;
  const payout =
    await subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate.execute(
      ownerId,
      {
        storeId,
        subjectId: employeeId,
      },
    );
  if (payout.kind !== "set-employee-work-wallet") {
    throw new Error("Missing designer payout wallet");
  }
  const slug = `youtube-cover-${randomUUID()}`;
  const skill = await social.skill.create({
    data: {
      slug,
      title: "Обложка для YouTube",
      description:
        "Сделай главный объект заметным на маленьком экране. Размести крупную контрастную надпись рядом с персонажем, оставив лицо открытым и свободное место под длительность ролика в правом нижнем углу.",
    },
  });
  await social.profilesToSkills.create({
    data: { profileId, skillId: skill.id },
  });

  const customerProfileId =
    await subject.storeEmployees.ensureActorProfile(customerId);
  const { source } = await new PersonalSources(subject).create(
    customerId,
    customerProfileId,
    {
      operationKey: randomUUID(),
      title: "Правила обложек канала о новостройках Петербурга",
      content:
        "Я риелтор. Продаю квартиры в новостройках Санкт-Петербурга семьям, которые выбирают первое жильё. На обложке обязательно должен быть человек в пиджаке. Открытый взгляд и доброжелательная улыбка помогают вызвать доверие. Покажи современный жилой квартал Петербурга. Исключи обещания гарантированной прибыли. Для обложки YouTube 16:9 о покупке первой квартиры в петербургской новостройке на Неве используй фирменный акцент — бирюзовый платок в кармане пиджака.",
    },
  );

  const { offer, product } = await subject.ecommerceCatalog.createOffer({
    subjectId: ownerId,
    data: {
      storeId,
      language: "ru",
      product: {
        slug,
        title: { ru: "Обложка для YouTube", en: "YouTube thumbnail" },
        shortDescription: {
          ru: "Выберите одну из трёх идей. Дизайнер подготовит обложку, внесёт правки и отправит счёт после согласования.",
        },
        kind: "service",
        singleUnitPerOrder: true,
        formula: "unit_price * quantity",
      },
      settings: { standalone: true, workPaymentMode: "fixed-result" },
      prices: [{ currencyId: rubId, amount: "500" }],
    },
  });
  const offerAttributes = await ecommerce.storesToProductsToAttributes.find({
    params: {
      filters: {
        and: [{ column: "storesToProductsId", method: "eq", value: offer.id }],
      },
    },
  });
  await subject.protectedContent.issueRecordPermissions(
    offerAttributes.map(
      ({ id }) => `${storesToProductsToAttributesRoute}/${id}`,
    ),
  );
  const funnel = await ecommerce.storesToCrmModuleFunnels.save({
    storeId,
    name: "Обложка для YouTube",
    kind: "individual-service",
    definition: {
      initialStageId: "intake",
      stages: coverStages(employeeId),
    },
  });
  await ecommerce.storesToProductsToCrmModuleFunnels.assign({
    storeId,
    productId: product.id,
    funnelId: funnel.id,
  });
  return {
    storeId,
    productId: product.id,
    productSlug: product.slug,
    offerId: offer.id,
    employeeId,
    profileId,
    customerProfileId,
    funnelId: funnel.id,
    sourceId: source.id,
    workPayoutId: payout.data.walletId,
  };
}
