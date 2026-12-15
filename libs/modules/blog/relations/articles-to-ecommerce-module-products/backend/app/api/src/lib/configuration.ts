import { route as recordRoute } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/blog/relations/articles-to-ecommerce-module-products/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        recordRoute,
        Table: Table,
        insertSchema,
        selectSchema,
        dump: {
          active: true,
          type: "json",
          directory: dataDirectory,
        },
        seed: {
          active: true,
          module: "blog",
          name: "articles-to-ecommerce-module-products",
          type: "relation",
          filters: [
            {
              column: "articleId",
              method: "eq",
              value: (data) => {
                const articleSeed = data.seeds.find(
                  (seed) =>
                    seed.name === "article" &&
                    seed.type === "model" &&
                    seed.module === "blog",
                );

                const articleEntity = articleSeed?.seeds.find(
                  (seed) => seed.dump.id === data.entity.dump.articleId,
                );

                return articleEntity?.new?.id || data.entity.dump.articleId;
              },
            },
            {
              column: "ecommerceModuleProductId",
              method: "eq",
              value: (data) => {
                const productSeed = data.seeds.find(
                  (seed) =>
                    seed.name === "product" &&
                    seed.type === "model" &&
                    seed.module === "ecommerce",
                );

                const productEntity = productSeed?.seeds.find(
                  (seed) =>
                    seed.dump.id === data.entity.dump.ecommerceModuleProductId,
                );

                return (
                  productEntity?.new?.id ||
                  data.entity.dump.ecommerceModuleProductId
                );
              },
            },
          ],
          transformers: [
            {
              field: "articleId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "article" &&
                      seed.type === "model" &&
                      seed.module === "blog",
                  )
                  ?.seeds?.filter(
                    (seed) => seed.dump.id === data.entity.dump.articleId,
                  );

                return relationEntites?.[0].new.id;
              },
            },
            {
              field: "ecommerceModuleProductId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "product" &&
                      seed.type === "model" &&
                      seed.module === "ecommerce",
                  )
                  ?.seeds?.filter(
                    (seed) =>
                      seed.dump.id ===
                      data.entity.dump.ecommerceModuleProductId,
                  );

                return relationEntites?.[0].new.id;
              },
            },
          ],
        },
      },
    });
  }
}
