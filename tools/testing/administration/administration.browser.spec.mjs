/**
 * BDD Suite: доступ и навигация в панели администратора (#240).
 * Given: посетитель, покупатель и временный администратор работают с одной витриной.
 * When: они открывают панель, меняют раздел и выбирают запись для редактирования.
 * Then: управлять сайтом может только администратор, а выбранная запись и раздел совпадают.
 */
import { afterEach, beforeEach, test } from "bun:test";
import { createAdministrator } from "../administrator-fixture";
import { browserVisitors } from "../authentication/visitors.mjs";
import { adminAccess } from "./access.mjs";
import { adminDashboard } from "./dashboard.mjs";
import { adminOverview } from "./overview.mjs";
import { adminWidgetDeletion, adminWidgets } from "./widgets.mjs";
import { adminProductDraft, adminProductLifecycle } from "./products.mjs";
import { adminWidgetRelations } from "./widget-relations.mjs";
import { adminPanel } from "./panel.mjs";
import { adminStoreGrants } from "./relation-grants.mjs";
import { adminOrderFiles } from "./relation-files.mjs";
import { adminReferences } from "./relation-references.mjs";

const visitors = browserVisitors();
let administrator;

beforeEach(async () => {
  administrator = await createAdministrator();
}, 30000);

afterEach(async () => {
  await administrator?.cleanup();
  administrator = undefined;
}, 60000);

test(
  "admin.access · Гость и покупатель не получают доступ, а после выхода панель закрывается",
  () => adminAccess(visitors, administrator),
  420000,
);

test(
  "admin.dashboard · Из панели можно перейти от страниц Host к кошельку и транзакции Billing",
  () => adminDashboard(visitors, administrator.credentials),
  300000,
);

test(
  "admin.overview · В Website Builder списки кнопок и групп не смешиваются и сменяются списком товаров",
  () => adminOverview(visitors, administrator.credentials),
  240000,
);

test(
  "admin.widgets · Виджеты разных вариантов доступны в одном списке, поиск открывает выбранную запись",
  () => adminWidgets(visitors, administrator.credentials),
  240000,
);

test(
  "admin.widget-deletion · Администратор восстанавливает виджет и подтверждает его окончательное удаление",
  () => adminWidgetDeletion(visitors, administrator),
  300000,
);

test(
  "admin.product-draft · Администратор сохраняет ввод после Escape и клика вне формы, затем отменяет создание",
  () => adminProductDraft(visitors, administrator.credentials),
  240000,
);

test(
  "admin.product-lifecycle · Администратор создаёт товар без краткого описания, редактирует, удаляет, восстанавливает и удаляет навсегда",
  () => adminProductLifecycle(visitors, administrator.credentials),
  300000,
);

test(
  "admin.panel · Администратор сворачивает меню без потери выбранной страницы и открывает настройки",
  () => adminPanel(visitors, administrator.credentials),
  240000,
);

test(
  "admin.widget-relations · Связь между виджетами Host и Website Builder открывает правильные записи",
  () => adminWidgetRelations(visitors, administrator.credentials),
  240000,
);

test(
  "admin.grants · Изменение доступа к магазину сохраняет защищённую связь сотрудника",
  () => adminStoreGrants(visitors, administrator),
  300000,
);

test(
  "admin.order-files · Администратор меняет вложения заказа, сохраняя чек",
  () => adminOrderFiles(visitors, administrator),
  300000,
);

test(
  "admin.references · Из связанных записей открываются нужные кошельки, операции и сообщения",
  () => adminReferences(visitors, administrator),
  360000,
);
