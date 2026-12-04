import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../service";
import { api as fileStorageFileApi } from "@sps/file-storage/models/file/sdk/server";
import { api as ordersToFileStorageModuleFilesApi } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/server";
import { api } from "@sps/ecommerce/models/order/sdk/server";
import { getHttpErrorType } from "@sps/backend-utils";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC secret key not found");
      }

      const uuid = c.req.param("uuid");
      const body = await c.req.parseBody();

      if (!uuid) {
        throw new Error("Validation error. Invalid id. Got: " + uuid);
      }

      if (typeof body["data"] !== "string") {
        throw new Error(
          "Invalid body['data']: " +
            body["data"] +
            ". Expected string, got: " +
            typeof body["data"],
        );
      }

      const previousEntity = await this.service.findById({ id: uuid });

      const data = JSON.parse(body["data"]);

      const entity = await this.service.update({ id: uuid, data });

      if (data.ordersToProducts) {
        const ordersToProducts =
          await this.service.module.ordersToProducts.find({
            params: {
              filters: {
                and: [
                  {
                    column: "orderId",
                    method: "eq",
                    value: uuid,
                  },
                ],
              },
            },
          });

        if (!ordersToProducts?.length) {
          throw new Error("Not Found error. No orders to products found");
        }

        for (const orderToProduct of data.ordersToProducts) {
          const existingOrderToProduct = ordersToProducts.find(
            (item) => item.id === orderToProduct.id,
          );

          if (existingOrderToProduct) {
            await api.ordersToProductsUpdate({
              id: uuid,
              orderToProductId: orderToProduct.id,
              data: {
                ...existingOrderToProduct,
                quantity: orderToProduct.quantity,
              },
              options: {
                headers: {
                  "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
                },
              },
            });
          }
        }

        return c.json({
          data: entity,
        });
      }

      await this.onPaymentStatusUpdated({ previousEntity, entity });

      return c.json({
        data: entity,
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  async onPaymentStatusUpdated({
    previousEntity,
    entity,
  }: {
    previousEntity: Awaited<ReturnType<Service["findById"]>>;
    entity: Awaited<ReturnType<Service["findById"]>>;
  }) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC secret key not found");
    }
    const uuid = entity?.id;
    if (!uuid) {
      return;
    }
    if (
      entity?.status === "paid" &&
      previousEntity &&
      ["paying", "canceling", "canceled"].includes(previousEntity.status)
    ) {
      if (await this.service.work?.findByOrder(uuid)) {
        return;
      }
      const service = this.service.receipts;
      const templateOrder = await service.data(entity);
      const fileStorageReceiptTemplateFiles = await service.templates();

      if (fileStorageReceiptTemplateFiles?.length) {
        for (const fileStorageReceiptTemplateFile of fileStorageReceiptTemplateFiles) {
          const templateId = fileStorageReceiptTemplateFile.id;
          await this.service.repository.withLifecycleLock(uuid, async () => {
            const receipts = this.service.module.ordersToFileStorageModuleFiles;
            const [existing] = await receipts.find({
              params: {
                filters: {
                  and: [
                    { column: "orderId", method: "eq", value: uuid },
                    {
                      column: "variant",
                      method: "eq",
                      value: "receipt-template",
                    },
                    {
                      column: "fileStorageModuleFileId",
                      method: "eq",
                      value: templateId,
                    },
                  ],
                },
                limit: 1,
              },
            });
            if (existing) {
              return;
            }

            const image = await service.render(
              templateOrder,
              fileStorageReceiptTemplateFile,
            );
            const receipt =
              await this.service.modules.fileStorage.file.privateContent.write(
                image,
              );
            await receipts.create({
              data: {
                orderId: uuid,
                fileStorageModuleFileId: templateId,
                variant: "receipt-template",
              },
            });
            await receipts.create({
              data: {
                orderId: uuid,
                fileStorageModuleFileId: receipt.id,
                variant: "receipt-private",
              },
            });
          });
        }
      }

      const productsToFileStorageModuleFiles =
        await this.service.module.product.module.productsToFileStorageModuleFiles.find(
          {
            params: {
              filters: {
                and: [
                  {
                    column: "productId",
                    method: "inArray",
                    value: templateOrder.ordersToProducts.map(
                      (line) => line.productId,
                    ),
                  },
                  {
                    column: "variant",
                    method: "eq",
                    value: "attachment-default",
                  },
                ],
              },
            },
          },
        );

      if (productsToFileStorageModuleFiles?.length) {
        const fileStorageModuleFiles =
          await this.service.modules.fileStorage.file.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: productsToFileStorageModuleFiles.map(
                      (productToFileStorageModuleFile) => {
                        return productToFileStorageModuleFile.fileStorageModuleFileId;
                      },
                    ),
                  },
                ],
              },
            },
          });

        if (fileStorageModuleFiles?.length) {
          for (const fileStorageModuleFile of fileStorageModuleFiles) {
            if (fileStorageModuleFile.variant === "default") {
              await ordersToFileStorageModuleFilesApi.create({
                data: {
                  orderId: uuid,
                  fileStorageModuleFileId: fileStorageModuleFile.id,
                  variant: "attachment-default",
                },
                options: {
                  headers: {
                    "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
                  },
                },
              });
            } else if (
              fileStorageModuleFile.variant.includes("generate-template-")
            ) {
              const generatedFile = await fileStorageFileApi.generate({
                data: {
                  generateData: {
                    variant: fileStorageModuleFile.variant,
                    width: fileStorageModuleFile.width,
                    height: fileStorageModuleFile.height,
                    ecommerce: { order: templateOrder },
                    fileStorage: {
                      file: fileStorageModuleFile,
                    },
                  },
                },
                options: {
                  headers: {
                    "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
                  },
                },
              });

              await ordersToFileStorageModuleFilesApi.create({
                data: {
                  orderId: uuid,
                  fileStorageModuleFileId: generatedFile.id,
                  variant: "attachment-default",
                },
                options: {
                  headers: {
                    "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
                  },
                },
              });
            }
          }
        }
      }
    }
  }
}
