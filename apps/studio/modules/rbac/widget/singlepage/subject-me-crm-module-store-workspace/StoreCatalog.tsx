import { Component as EcommerceModuleProduct } from "../../../../ecommerce/product";
import { Component as EcommerceModuleAttribute } from "../../../../ecommerce/attribute";
import { Component as EcommerceModuleAttributeKey } from "../../../../ecommerce/attribute-key";
import { Component as EcommerceModuleCategory } from "../../../../ecommerce/category";
import { s, stack } from "../../../../shared/store-fields";
import { Plus } from "lucide-react";
import {
  type CatalogFormProps,
  type Directory,
} from "../../../../ecommerce/store/shared/Records";
import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
function DirectoryPage({
  dir,
  data,
  en,
  id,
  navigate,
  update,
}: IStoreProps & { dir: Directory }) {
  const categories = dir === "categories",
    keys = dir === "attributeKeys";
  const items = data[dir];

  const [mode, selected] = id?.split("/") ?? [];
  const row = items.find((r) => r.id === selected) ?? items[0];
  const create = categories
    ? en
      ? "New category"
      : "Новая категория"
    : keys
      ? en
        ? "New attribute key"
        : "Новый ключ атрибута"
      : en
        ? "New attribute"
        : "Новый атрибут";
  const edit = categories
    ? en
      ? "Edit category"
      : "Изменить категорию"
    : keys
      ? en
        ? "Edit attribute key"
        : "Изменить ключ атрибута"
      : en
        ? "Edit attribute"
        : "Изменить атрибут";
  const options: CatalogFormProps = {
    en,
    data,
    onCancel: () =>
      navigate(dir, mode === "edit" ? "view/" + row?.id : undefined),
    onSave: (change, id, products) => {
      update({
        ...change,
        ...(products && {
          products: data.products.map((x) => ({
            ...x,
            categoryIds: [
              ...x.categoryIds.filter((k) => k !== id),
              ...(products.includes(x.id) ? [id] : []),
            ],
          })),
        }),
      });
      navigate(dir, "view/" + id);
    },
  };
  if (mode === "new" || mode === "edit") {
    const current = mode === "edit" ? row?.id : undefined;
    return (
      <div className={stack + " mx-auto w-full max-w-3xl"}>
        <h2 className={s.title}>{mode === "edit" ? edit : create}</h2>
        {categories ? (
          <EcommerceModuleCategory
            {...options}
            variant="store-form"
            offers={data.products}
            initial={data.categories.find((i) => i.id === current)}
          />
        ) : keys ? (
          <EcommerceModuleAttributeKey
            {...options}
            variant="store-form"
            initial={data.attributeKeys.find((i) => i.id === current)}
          />
        ) : (
          <EcommerceModuleAttribute
            {...options}
            variant="store-form"
            initial={data.attributes.find((i) => i.id === current)}
          />
        )}
      </div>
    );
  }

  if (mode === "view" && row) {
    const onEdit = () => navigate(dir, "edit/" + row.id);
    if ("field" in row)
      return (
        <EcommerceModuleAttributeKey
          variant="store-overview"
          item={row}
          en={en}
          onEdit={onEdit}
          related={
            <EcommerceModuleAttribute
              variant="store-values"
              en={en}
              items={data.attributes.filter((a) => a.keyId === row.id)}
              onSelect={(id) => navigate("attributes", "view/" + id)}
            />
          }
        />
      );
    const related = (
      <EcommerceModuleProduct
        variant="store-list"
        en={en}
        navigate={navigate}
        items={data.products.filter((p) =>
          "photos" in row
            ? p.categoryIds.includes(row.id)
            : p.attributeIds.includes(row.id),
        )}
      />
    );
    if ("photos" in row)
      return (
        <EcommerceModuleCategory
          variant="store-overview"
          item={row}
          en={en}
          onEdit={onEdit}
          related={related}
          gallery={
            row.photos.length > 0 ? (
              <EcommerceModuleProduct
                variant="gallery"
                title={row.title}
                embedded
                images={row.photos.map((src, i) => ({
                  src,
                  alt: row.title + " · " + (i + 1),
                }))}
              />
            ) : undefined
          }
        />
      );
    return (
      <EcommerceModuleAttribute
        variant="store-overview"
        item={row}
        en={en}
        onEdit={onEdit}
        attributeKey={data.attributeKeys.find((k) => k.id === row.keyId)}
        related={related}
      />
    );
  }
  const actions = {
    en,
    onCreate: () => navigate(dir, "new"),
    onSelect: (id: string) => navigate(dir, "view/" + id),
  };
  if (categories)
    return (
      <EcommerceModuleCategory
        {...actions}
        items={data.categories}
        offers={data.products}
        variant="store-list"
      />
    );
  if (keys)
    return (
      <EcommerceModuleAttributeKey
        {...actions}
        items={data.attributeKeys}
        variant="store-list"
      />
    );
  return (
    <EcommerceModuleAttribute
      {...actions}
      items={data.attributes}
      keys={data.attributeKeys}
      variant="store-list"
    />
  );
}
export function StoreCatalog(props: IStoreProps) {
  const { data, page, id, en, navigate } = props;
  const dir = page.startsWith("category")
    ? "categories"
    : page.startsWith("attributeKey")
      ? "attributeKeys"
      : page.startsWith("attribute")
        ? "attributes"
        : undefined;
  if (dir && page !== dir)
    return (
      <DirectoryPage
        {...props}
        dir={dir}
        id={page.endsWith("Edit") ? "edit" : "view"}
      />
    );
  if (
    page === "categories" ||
    page === "attributeKeys" ||
    page === "attributes"
  )
    return <DirectoryPage key={id} dir={page} {...props} />;
  if (page === "productCreate" || page === "productEdit")
    return (
      <EcommerceModuleProduct
        {...props}
        variant="store-form"
        original={
          page === "productEdit"
            ? (data.products.find((x) => x.id === id) ?? data.products[0])
            : undefined
        }
      />
    );
  const item = data.products.find((r) => r.id === id) ?? data.products[0];
  if (page === "productDetail" && item)
    return (
      <EcommerceModuleProduct
        key={item.id}
        item={item}
        {...props}
        variant="store-overview"
      />
    );
  return (
    <EcommerceModuleProduct
      variant="store-list"
      items={data.products}
      en={en}
      navigate={navigate}
      action={
        <button
          type="button"
          className={s.primary}
          onClick={() => navigate("productCreate")}
        >
          <Plus />
          {en ? "New offer" : "Новое предложение"}
        </button>
      }
    />
  );
}
