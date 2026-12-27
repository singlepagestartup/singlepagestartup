import { ContainerModule } from "inversify";
import {
  configureRecordAccess,
  createAppBootstrap,
  DI,
  ExceptionFilter,
  type IAppAssembly,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { Configuration } from "./configuration";
import { Repository } from "./repository";
import { Controller } from "./controller";
import { Service } from "./service";
import { App } from "./app";
import { SubjectDI } from "./di";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { createModule } from "./service/module";
import { Service as EcommerceCatalog } from "./service/startup/ecommerce/catalog";
import type { IConstructorProps as ICatalogDependencies } from "./service/singlepage/ecommerce/catalog";
import { Service as SecurityNotifications } from "./service/startup/security-notifications";
import { Service as IsAuthorizedService } from "./service/startup/is-authorized";
import { Service as EcommerceOrderProceedService } from "./service/startup/ecommerce/order/proceed";

const bindings = new ContainerModule(({ bind }) => {
  bind<IExceptionFilter>(DI.IExceptionFilter).to(ExceptionFilter);
  bind<App>(DI.IApp).to(App);
  bind<Controller>(DI.IController).to(Controller).inSingletonScope();
  bind<Repository>(DI.IRepository).to(Repository);
  bind<Service>(DI.IService).to(Service).inSingletonScope();
  bind<Configuration>(DI.IConfiguration).to(Configuration);
  bind<SecurityNotifications>(SubjectDI.ISecurityNotificationsService)
    .toDynamicValue(({ get }) => {
      const assembly = get<IAppAssembly>(DI.IAppAssembly);
      const module = assembly.getOrCreate(createModule);
      const modules = assembly.getOrCreate(createModules);
      return new SecurityNotifications({
        get role() {
          return module.role;
        },
        get subjectsToRoles() {
          return module.subjectsToRoles;
        },
        get subjectsToIdentities() {
          return module.subjectsToIdentities;
        },
        get identity() {
          return module.identity;
        },
        get topic() {
          return modules.notification.topic;
        },
        get template() {
          return modules.notification.template;
        },
        get channel() {
          return modules.broadcast.channel;
        },
      });
    })
    .inSingletonScope();
  bind<IsAuthorizedService>(SubjectDI.IIsAuthorizedService)
    .toDynamicValue(({ get }) => {
      const module = get<IAppAssembly>(DI.IAppAssembly).getOrCreate(
        createModule,
      );
      return new IsAuthorizedService(get<Repository>(DI.IRepository), {
        readableRecordPaths: (actor, paths) =>
          get<Service>(DI.IService).permissionVisibility.readableRecordPaths(
            actor,
            paths,
          ),
        permission: {
          resolveByRoute: (props) =>
            module.role.module.rolesToPermissions.resolveActivePermission(
              props,
            ),
          resolveRootPermission: (type) =>
            module.role.module.permission.resolveRootPermission(type),
        },
        get rolesToPermissions() {
          return module.role.module.rolesToPermissions;
        },
        get subjectsToRoles() {
          return module.subjectsToRoles;
        },
      });
    })
    .inSingletonScope();
  bind<EcommerceOrderProceedService>(SubjectDI.IEcommerceOrderProceedService)
    .toDynamicValue(({ get }) => {
      const assembly = get<IAppAssembly>(DI.IAppAssembly);
      return new EcommerceOrderProceedService({
        repository: get<Repository>(DI.IRepository),
        module: assembly.getOrCreate(createModule),
        modules: assembly.getOrCreate(createModules),
        notify: (props) => get<Service>(DI.IService).notify(props),
        ecommerceProductCheckout: (props) =>
          get<Service>(DI.IService).ecommerceProductCheckout(props),
        ecommerceOrderRenewal: (props) =>
          get<Service>(DI.IService).ecommerceModuleOrderRenewal(props),
      });
    })
    .inSingletonScope();
});

export const serviceBootstrap = createAppBootstrap<App, Service>(
  bindings,
  (container, assembly) => {
    const modules = assembly.getOrCreate(createModules);
    const module = assembly.getOrCreate(createModule);
    module.subjectsToEcommerceModuleStores.configureOwnerChange(
      (storeId, subjectId) =>
        container
          .get<Service>(DI.IService)
          .storeAdministrators.membership(storeId, subjectId),
    );
    module.subjectsToBillingModuleWallets.configureWalletCreated(
      (subjectId, walletId) =>
        container
          .get<Service>(DI.IService)
          .walletPermissions.personal(subjectId, walletId),
    );
    modules.ecommerce.storesToBillingModuleWallets.configureSettlementChange(
      (storeId, walletId) =>
        container
          .get<Service>(DI.IService)
          .storeAdministrators.settlement(storeId, walletId),
    );
    modules.ecommerce.order.configureDeletionGuard((orderId) =>
      container.get<Service>(DI.IService).purchaseAttempts.hasOrder(orderId),
    );
    modules.ecommerce.order.configureStatusDelivery((order, previousStatus) =>
      container
        .get<Service>(DI.IService)
        .orderWork.postStatusChange(order, previousStatus),
    );
    modules.ecommerce.order.configurePaymentDelivery((event) =>
      container.get<Service>(DI.IService).orderWork.consumePayment(event),
    );
    modules.ecommerce.attribute.configureHttpUpdateGuard((props, update) =>
      container
        .get<Service>(DI.IService)
        .ecommerceCatalog.guardHttpAttributeUpdate(props, update),
    );
    modules.crm.task.configureServiceManager(
      (actorId, task) =>
        container
          .get<Service>(DI.IService)
          .crmWorkspace.serviceChatManager(actorId, task),
      (storeId) =>
        container
          .get<Service>(DI.IService)
          .crmWorkspace.humanStoreOwnerIds(storeId),
    );
    modules.crm.task.configureOrderCompletion(async (task) => {
      await container
        .get<EcommerceOrderProceedService>(
          SubjectDI.IEcommerceOrderProceedService,
        )
        .completeDeliveredTask(task);
      const subject = container.get<Service>(DI.IService);
      await subject.customerWork.orderSupport.ensure(task);
    });
    container
      .bind<EcommerceCatalog>(SubjectDI.IEcommerceCatalogService)
      .toDynamicValue(({ get }) => {
        const { billing, ecommerce, social } = modules;
        return new EcommerceCatalog({
          issueRecordPermissions: (paths) =>
            container
              .get<Service>(DI.IService)
              .protectedContent.issueRecordPermissions(paths),
          repository: get<Repository>(DI.IRepository),
          entities: {
            get "orders-to-products-to-stores-to-products"() {
              return ecommerce.ordersToProductsToStoresToProducts;
            },
            get "orders-to-billing-module-payment-intents-to-stores-to-products"() {
              return ecommerce.ordersToBillingModulePaymentIntentsToStoresToProducts;
            },
            get "subjects-to-ecommerce-module-orders"() {
              return module.subjectsToEcommerceModuleOrders;
            },
            get stores() {
              return ecommerce.store;
            },
            get products() {
              return ecommerce.product;
            },
            get attributes() {
              return ecommerce.attribute;
            },
            get "attribute-keys"() {
              return ecommerce.attributeKey;
            },
            get currencies() {
              return billing.currency;
            },
            get "stores-to-products"() {
              return ecommerce.storesToProducts;
            },
            get "stores-to-products-to-stores-to-products"() {
              return ecommerce.storesToProductsToStoresToProducts;
            },
            get "stores-to-attributes"() {
              return ecommerce.storesToAttributes;
            },
            get "products-to-attributes"() {
              return ecommerce.productsToAttributes;
            },
            get "stores-to-products-to-attributes"() {
              return ecommerce.storesToProductsToAttributes;
            },
            get "attribute-keys-to-attributes"() {
              return ecommerce.attributeKeysToAttributes;
            },
            get "attributes-to-billing-module-currencies"() {
              return ecommerce.attributesToBillingModuleCurrencies;
            },
            get "subjects-to-ecommerce-module-stores"() {
              return module.subjectsToEcommerceModuleStores;
            },
            get "subjects-to-ecommerce-module-products"() {
              return module.subjectsToEcommerceModuleProducts;
            },
            get "profiles-to-ecommerce-module-products"() {
              return social.profilesToEcommerceModuleProducts;
            },
          } as unknown as ICatalogDependencies["entities"],
          isAdmin: async (subjectId) => {
            const roles = await module.role.find({
              params: {
                filters: {
                  and: [{ column: "slug", method: "eq", value: "admin" }],
                },
              },
            });
            const ids = roles.map((role) => role.id);
            const links = await module.subjectsToRoles.find({
              params: {
                filters: {
                  and: [
                    { column: "subjectId", method: "eq", value: subjectId },
                  ],
                },
              },
            });
            return links.some(
              (link) =>
                link.subjectId === subjectId && ids.includes(link.roleId),
            );
          },
          validateWorkTariff: (offerId, expression) =>
            ecommerce.storesToProducts.workTariff(offerId, expression),
          get stock() {
            return ecommerce.order.ordersToBillingModulePaymentIntents;
          },
        });
      })
      .inSingletonScope();
  },
);

export const { bootstrap, createService } = serviceBootstrap;

export function configureSubjectRecordAccess(assembly: IAppAssembly) {
  const subject = createService(assembly);
  configureRecordAccess(subject.recordAccess, assembly);
  subject.modules.fileStorage.file.configurePublicationImageScope(
    subject.modules.blog.articlesToFileStorageModuleFiles.publicationImageScope(),
  );
  return subject;
}
