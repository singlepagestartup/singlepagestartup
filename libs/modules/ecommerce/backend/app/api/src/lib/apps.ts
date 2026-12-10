import { serviceBootstrap as ordersToFileStorageModuleFilesToCrmModuleTasksToStagesApp } from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToProductsToCrmModuleTasksToStagesApp } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToCrmModuleTasksToStagesApp } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as StoresToProductsToCrmModuleTasksApp } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as OrdersToCrmModuleTasksApp } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as StoresToCrmModuleFunnelsApp } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as StoresToProductsToCrmModuleFunnelsApp } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingModulePaymentIntentsToStoresToProductsToAttributesApp } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingModulePaymentIntentsToStoresToBillingModuleWalletsApp } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-billing-module-wallets/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToBillingModuleWalletsToBillingModuleTransactionsApp } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingModulePaymentIntentsToStoresToProductsApp } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingModulePaymentIntentsToOrdersToProductsApp } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToProductsToOrdersToProductsApp } from "@sps/ecommerce/relations/orders-to-products-to-orders-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToProductsToStoresToProductsApp } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToProductsToBillingModuleTransactionsApp } from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToBillingModuleWalletsToBillingModuleCurrenciesApp } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingModulePaymentIntentsToBillingModuleWalletsApp } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as OrdersToBillingModuleTransactionsApp } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as StoresToBillingModuleWalletsApp } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToProductsToStoresToProductsApp } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as categoriesToWebsiteBuilderModuleWidgets } from "@sps/ecommerce/relations/categories-to-website-builder-module-widgets/backend/app/api/src/lib/bootstrap";
import {
  createModuleChildApp,
  defaultAppAssembly,
  type IAppAssembly,
  type IModuleAppEntry,
} from "@sps/shared-backend-api";
import { serviceBootstrap as widgetApp } from "@sps/ecommerce/models/widget/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storeApp } from "@sps/ecommerce/models/store/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as productApp } from "@sps/ecommerce/models/product/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as categoryApp } from "@sps/ecommerce/models/category/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as orderApp } from "@sps/ecommerce/models/order/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as attributeApp } from "@sps/ecommerce/models/attribute/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as attributeKeyApp } from "@sps/ecommerce/models/attribute-key/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as attributesToAttributeKeysApp } from "@sps/ecommerce/relations/attribute-keys-to-attributes/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as productsToAttributesApp } from "@sps/ecommerce/relations/products-to-attributes/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToProductsApp } from "@sps/ecommerce/relations/orders-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingPaymentIntentsApp } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToBillingCurrenciesApp } from "@sps/ecommerce/relations/orders-to-billing-module-currencies/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as ordersToFileStorageModuleFiles } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToProductsApp } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToOrdersApp } from "@sps/ecommerce/relations/stores-to-orders/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToProductsToAttributesApp } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storesToAttributesApp } from "@sps/ecommerce/relations/stores-to-attributes/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as categoriesToProductsApp } from "@sps/ecommerce/relations/categories-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as productsToFileStorageModuleWidgetsApp } from "@sps/ecommerce/relations/products-to-file-storage-module-files/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as productsToWebsiteBuilderModuleWidgetsApp } from "@sps/ecommerce/relations/products-to-website-builder-module-widgets/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as categoriesToFileStorageModuleWidgetsApp } from "@sps/ecommerce/relations/categories-to-file-storage-module-files/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as widgetsToCategoriesApp } from "@sps/ecommerce/relations/widgets-to-categories/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as widgetsToProductsApp } from "@sps/ecommerce/relations/widgets-to-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as widgetsToStoresApp } from "@sps/ecommerce/relations/widgets-to-stores/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as attributesToBillingModuleCurrenciesApp } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/app/api/src/lib/bootstrap";

export class Apps {
  apps: IModuleAppEntry[] = [];

  constructor(private readonly assembly: IAppAssembly = defaultAppAssembly) {
    this.bindApps();
  }

  bindApps() {
    this.apps.push({
      type: "relation",
      route:
        "/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages",
      app: createModuleChildApp(
        ordersToFileStorageModuleFilesToCrmModuleTasksToStagesApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-products-to-crm-module-tasks-to-stages",
      app: createModuleChildApp(
        storesToProductsToCrmModuleTasksToStagesApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-crm-module-tasks-to-stages",
      app: createModuleChildApp(
        ordersToCrmModuleTasksToStagesApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-products-to-crm-module-tasks",
      app: createModuleChildApp(
        StoresToProductsToCrmModuleTasksApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-crm-module-tasks",
      app: createModuleChildApp(OrdersToCrmModuleTasksApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-crm-module-funnels",
      app: createModuleChildApp(StoresToCrmModuleFunnelsApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-products-to-crm-module-funnels",
      app: createModuleChildApp(
        StoresToProductsToCrmModuleFunnelsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route:
        "/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes",
      app: createModuleChildApp(
        ordersToBillingModulePaymentIntentsToStoresToProductsToAttributesApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route:
        "/orders-to-billing-module-payment-intents-to-stores-to-billing-module-wallets",
      app: createModuleChildApp(
        ordersToBillingModulePaymentIntentsToStoresToBillingModuleWalletsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-billing-module-wallets-to-billing-module-transactions",
      app: createModuleChildApp(
        storesToBillingModuleWalletsToBillingModuleTransactionsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-billing-module-payment-intents-to-stores-to-products",
      app: createModuleChildApp(
        ordersToBillingModulePaymentIntentsToStoresToProductsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-billing-module-payment-intents-to-orders-to-products",
      app: createModuleChildApp(
        ordersToBillingModulePaymentIntentsToOrdersToProductsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-products-to-orders-to-products",
      app: createModuleChildApp(
        ordersToProductsToOrdersToProductsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-products-to-stores-to-products",
      app: createModuleChildApp(
        ordersToProductsToStoresToProductsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-products-to-billing-module-transactions",
      app: createModuleChildApp(
        ordersToProductsToBillingModuleTransactionsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-billing-module-wallets-to-billing-module-currencies",
      app: createModuleChildApp(
        storesToBillingModuleWalletsToBillingModuleCurrenciesApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route:
        "/orders-to-billing-module-payment-intents-to-billing-module-wallets",
      app: createModuleChildApp(
        ordersToBillingModulePaymentIntentsToBillingModuleWalletsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-billing-module-transactions",
      app: createModuleChildApp(
        OrdersToBillingModuleTransactionsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-billing-module-wallets",
      app: createModuleChildApp(StoresToBillingModuleWalletsApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/categories-to-website-builder-module-widgets",
      app: createModuleChildApp(
        categoriesToWebsiteBuilderModuleWidgets,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "model",
      route: "/widgets",
      app: createModuleChildApp(widgetApp, this.assembly),
    });
    this.apps.push({
      type: "model",
      route: "/stores",
      app: createModuleChildApp(storeApp, this.assembly),
    });
    this.apps.push({
      type: "model",
      route: "/products",
      app: createModuleChildApp(productApp, this.assembly),
    });
    this.apps.push({
      type: "model",
      route: "/categories",
      app: createModuleChildApp(categoryApp, this.assembly),
    });
    this.apps.push({
      type: "model",
      route: "/orders",
      app: createModuleChildApp(orderApp, this.assembly),
    });
    this.apps.push({
      type: "model",
      route: "/attributes",
      app: createModuleChildApp(attributeApp, this.assembly),
    });
    this.apps.push({
      type: "model",
      route: "/attribute-keys",
      app: createModuleChildApp(attributeKeyApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/attribute-keys-to-attributes",
      app: createModuleChildApp(attributesToAttributeKeysApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/products-to-attributes",
      app: createModuleChildApp(productsToAttributesApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-products",
      app: createModuleChildApp(ordersToProductsApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-billing-module-payment-intents",
      app: createModuleChildApp(
        ordersToBillingPaymentIntentsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-billing-module-currencies",
      app: createModuleChildApp(ordersToBillingCurrenciesApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/orders-to-file-storage-module-files",
      app: createModuleChildApp(ordersToFileStorageModuleFiles, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/categories-to-products",
      app: createModuleChildApp(categoriesToProductsApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-products",
      app: createModuleChildApp(storesToProductsApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-orders",
      app: createModuleChildApp(storesToOrdersApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-products-to-attributes",
      app: createModuleChildApp(storesToProductsToAttributesApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-attributes",
      app: createModuleChildApp(storesToAttributesApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/products-to-file-storage-module-files",
      app: createModuleChildApp(
        productsToFileStorageModuleWidgetsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/products-to-website-builder-module-widgets",
      app: createModuleChildApp(
        productsToWebsiteBuilderModuleWidgetsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/categories-to-file-storage-module-files",
      app: createModuleChildApp(
        categoriesToFileStorageModuleWidgetsApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/widgets-to-categories",
      app: createModuleChildApp(widgetsToCategoriesApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/widgets-to-products",
      app: createModuleChildApp(widgetsToProductsApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/widgets-to-stores",
      app: createModuleChildApp(widgetsToStoresApp, this.assembly),
    });
    this.apps.push({
      type: "relation",
      route: "/attributes-to-billing-module-currencies",
      app: createModuleChildApp(
        attributesToBillingModuleCurrenciesApp,
        this.assembly,
      ),
    });
    this.apps.push({
      type: "relation",
      route: "/stores-to-products-to-stores-to-products",
      app: createModuleChildApp(
        storesToProductsToStoresToProductsApp,
        this.assembly,
      ),
    });
  }
}
