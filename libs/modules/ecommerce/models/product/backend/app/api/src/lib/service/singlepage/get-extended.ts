import { IModel as IEcommerceModuleProduct } from "@sps/ecommerce/models/product/sdk/model";
import { IModel as IEcommerceModuleProductsToAttributes } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import { IModel as IEcommerceModuleAttribute } from "@sps/ecommerce/models/attribute/sdk/model";
import { IModel as IEcommerceModuleAttributeKeysToAttributes } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/model";
import { IModel as IEcommerceModuleAttributeKey } from "@sps/ecommerce/models/attribute-key/sdk/model";
import { IModel as IEcommerceModuleAttributesToBillingModuleCurrencies } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/sdk/model";
import { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";
import { IModel as IEcommerceModuleProductsToFileStorageModuleFiles } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/model";
import { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import { Service as BillingCurrencyService } from "@sps/billing/models/currency/backend/app/api/src/lib/service";
import { Service as FileStorageFileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";
import { Service as ProductsToAttributesService } from "@sps/ecommerce/relations/products-to-attributes/backend/app/api/src/lib/service";
import { Service as AttributeService } from "@sps/ecommerce/models/attribute/backend/app/api/src/lib/service";
import { Service as AttributeKeysToAttributesService } from "@sps/ecommerce/relations/attribute-keys-to-attributes/backend/app/api/src/lib/service";
import { Service as AttributeKeyService } from "@sps/ecommerce/models/attribute-key/backend/app/api/src/lib/service";
import { Service as AttributesToBillingModuleCurrenciesService } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/app/api/src/lib/service";
import { Service as ProductsToFileStorageModuleFilesService } from "@sps/ecommerce/relations/products-to-file-storage-module-files/backend/app/api/src/lib/service";

export type IExecuteProps = {
  id: IEcommerceModuleProduct["id"];
};

type IExtendedEcommerceModuleAttribute = IEcommerceModuleAttribute & {
  attributeKeysToAttribute?: (IEcommerceModuleAttributeKeysToAttributes & {
    attributeKey?: IEcommerceModuleAttributeKey;
  })[];
  attributesToBillingModuleCurrencies?: (IEcommerceModuleAttributesToBillingModuleCurrencies & {
    billingModuleCurrency?: IBillingModuleCurrency;
  })[];
};

export type IResult = IEcommerceModuleProduct & {
  productsToAttributes?: (IEcommerceModuleProductsToAttributes & {
    attribute: IExtendedEcommerceModuleAttribute;
  })[];
  productsToFileStorageModuleFiles?: (IEcommerceModuleProductsToFileStorageModuleFiles & {
    fileStorageModuleFile?: IFileStorageModuleFile;
  })[];
};

type IConstructorProps = {
  findById: (props: {
    id: IEcommerceModuleProduct["id"];
  }) => Promise<IEcommerceModuleProduct | null>;
  productsToAttributes: ProductsToAttributesService;
  attribute: AttributeService;
  attributeKeysToAttributes: AttributeKeysToAttributesService;
  attributeKey: AttributeKeyService;
  attributesToBillingModuleCurrencies: AttributesToBillingModuleCurrenciesService;
  productsToFileStorageModuleFiles: ProductsToFileStorageModuleFilesService;
  currency: BillingCurrencyService;
  file: FileStorageFileService;
};

export class Service {
  findById: IConstructorProps["findById"];
  productsToAttributes: ProductsToAttributesService;
  attribute: AttributeService;
  attributeKeysToAttributes: AttributeKeysToAttributesService;
  attributeKey: AttributeKeyService;
  attributesToBillingModuleCurrencies: AttributesToBillingModuleCurrenciesService;
  productsToFileStorageModuleFiles: ProductsToFileStorageModuleFilesService;
  currency: IConstructorProps["currency"];
  file: IConstructorProps["file"];

  constructor(props: IConstructorProps) {
    this.findById = props.findById;
    this.productsToAttributes = props.productsToAttributes;
    this.attribute = props.attribute;
    this.attributeKeysToAttributes = props.attributeKeysToAttributes;
    this.attributeKey = props.attributeKey;
    this.attributesToBillingModuleCurrencies =
      props.attributesToBillingModuleCurrencies;
    this.productsToFileStorageModuleFiles =
      props.productsToFileStorageModuleFiles;
    this.currency = props.currency;
    this.file = props.file;
  }

  protected async extendedEcommerceModuleAttributeById(props: {
    id: IEcommerceModuleAttribute["id"];
  }): Promise<IExtendedEcommerceModuleAttribute | null> {
    const [ecommerceModuleAttribute] = await this.attribute.find({
      params: {
        filters: { and: [{ column: "id", method: "eq", value: props.id }] },
        limit: 1,
      },
    });

    if (!ecommerceModuleAttribute) {
      return null;
    }

    const [attributeKeysToAttributes, attributesToBillingModuleCurrencies] =
      await Promise.all([
        this.attributeKeysToAttributes.find({
          params: {
            filters: {
              and: [
                {
                  column: "attributeId",
                  method: "eq",
                  value: props.id,
                },
              ],
            },
          },
        }),
        this.attributesToBillingModuleCurrencies.find({
          params: {
            filters: {
              and: [
                {
                  column: "attributeId",
                  method: "eq",
                  value: props.id,
                },
              ],
            },
          },
        }),
      ]);

    const [attributeKeys, billingModuleCurrencies] = await Promise.all([
      attributeKeysToAttributes?.length
        ? this.attributeKey.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: attributeKeysToAttributes.map(
                      (item) => item.attributeKeyId,
                    ),
                  },
                ],
              },
            },
          })
        : Promise.resolve([]),
      attributesToBillingModuleCurrencies?.length
        ? this.currency.find({
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "inArray",
                    value: attributesToBillingModuleCurrencies.map(
                      (item) => item.billingModuleCurrencyId,
                    ),
                  },
                ],
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const attributeKeysById = new Map(
      (attributeKeys ?? []).map((item) => [item.id, item]),
    );
    const billingModuleCurrenciesById = new Map(
      (billingModuleCurrencies ?? []).map((item) => [item.id, item]),
    );

    return {
      ...ecommerceModuleAttribute,
      attributeKeysToAttribute:
        attributeKeysToAttributes?.map((item) => {
          return {
            ...item,
            attributeKey: attributeKeysById.get(item.attributeKeyId),
          };
        }) ?? [],
      attributesToBillingModuleCurrencies:
        attributesToBillingModuleCurrencies?.map((item) => {
          return {
            ...item,
            billingModuleCurrency: billingModuleCurrenciesById.get(
              item.billingModuleCurrencyId,
            ),
          };
        }) ?? [],
    };
  }

  async execute(props: IExecuteProps): Promise<IResult> {
    const ecommerceModuleProduct = await this.findById({
      id: props.id,
    });

    if (!ecommerceModuleProduct) {
      throw new Error("Not found error. 'product' not found.");
    }

    const productsToAttributes = await this.productsToAttributes.find({
      params: {
        filters: {
          and: [
            {
              column: "productId",
              method: "eq",
              value: props.id,
            },
          ],
        },
      },
    });

    let productsToAttributesWithAttributes;
    if (productsToAttributes?.length) {
      const attributes = await Promise.all(
        productsToAttributes.map(async (item) => {
          const relation = { ...item };
          const attribute = await this.extendedEcommerceModuleAttributeById({
            id: item.attributeId,
          });
          return (
            attribute && {
              ...relation,
              attribute,
            }
          );
        }),
      );
      productsToAttributesWithAttributes = attributes.filter(
        (item): item is NonNullable<typeof item> => item !== null,
      );
    } else {
      productsToAttributesWithAttributes = [];
    }

    const productsToFileStorageModuleFiles =
      await this.productsToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [
              {
                column: "productId",
                method: "eq",
                value: props.id,
              },
            ],
          },
        },
      });

    let fileStorageModuleFiles: IFileStorageModuleFile[] | null;
    if (productsToFileStorageModuleFiles?.length) {
      fileStorageModuleFiles = await this.file.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: productsToFileStorageModuleFiles.map(
                  (item) => item.fileStorageModuleFileId,
                ),
              },
            ],
          },
        },
      });
    } else {
      fileStorageModuleFiles = [];
    }

    const fileStorageModuleFilesById = new Map(
      (fileStorageModuleFiles ?? []).map((item) => [item.id, item]),
    );

    return {
      ...ecommerceModuleProduct,
      productsToAttributes: productsToAttributesWithAttributes,
      productsToFileStorageModuleFiles:
        productsToFileStorageModuleFiles?.map((item) => {
          return {
            ...item,
            fileStorageModuleFile: fileStorageModuleFilesById.get(
              item.fileStorageModuleFileId,
            ),
          };
        }) ?? [],
    };
  }
}
