import { useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { price, type IProduct, type IStoreProps } from "./store";
import { StoreRows } from "./StoreRows";
import { StoreOrderRows } from "./StoreOrderRows";
import { variant } from "./interface";

const field = "grid min-w-0 content-start gap-2 text-sm font-medium";
const directoryTitles = {
  categories: ["Категории", "Categories"],
  attributes: ["Атрибуты", "Attributes"],
  attributeKeys: ["Ключи атрибутов", "Attribute keys"],
};

function Directory({
  data,
  en,
  role,
  update,
  directory,
}: IStoreProps & { directory: keyof typeof directoryTitles }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const items = data[directory];
  const add = en ? "Add" : "Добавить";
  return (
    <div className="grid gap-4">
      {adding && (
        <form
          className={styles.panel + " grid min-w-0 gap-4"}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const name = String(form.get("title")).trim();
            const item =
              directory === "attributes"
                ? form.get("key") + " · " + name
                : name;
            if (
              !name ||
              items.some((value) => value.toLowerCase() === item.toLowerCase())
            ) {
              setError(
                en ? "Enter a unique value." : "Укажите уникальное значение.",
              );
              return;
            }
            update({ [directory]: [item, ...items] });
            setAdding(false);
          }}
        >
          {directory === "attributes" && (
            <label className={field}>
              {en ? "Attribute key" : "Ключ атрибута"}
              <select required name="key" className={styles.field}>
                {data.attributeKeys.map((key) => (
                  <option key={key}>{key}</option>
                ))}
              </select>
            </label>
          )}
          <label className={field}>
            {directory === "attributes"
              ? en
                ? "Value"
                : "Значение"
              : en
                ? "Name"
                : "Название"}
            <input
              autoFocus
              required
              className={styles.field}
              name="title"
              onChange={() => setError("")}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={styles.primary}>
              {en ? "Save" : "Сохранить"}
            </button>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => setAdding(false)}
            >
              {en ? "Cancel" : "Отмена"}
            </button>
          </div>
        </form>
      )}
      <StoreRows
        en={en}
        title={directoryTitles[directory][en ? 1 : 0]}
        label={en ? "Name" : "Название"}
        empty={en ? "No entries yet." : "Записей пока нет."}
        placeholder={en ? "Search" : "Поиск"}
        rows={items.map((item) => ({ id: item, title: item }))}
        action={
          role === "owner" &&
          !adding && (
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                setAdding(true);
                setError("");
              }}
              disabled={
                directory === "attributes" && !data.attributeKeys.length
              }
            >
              <Plus aria-hidden />
              {add}
            </button>
          )
        }
      />
      {directory === "attributes" && !data.attributeKeys.length && (
        <p className={styles.description}>
          {en
            ? "Add an attribute key first."
            : "Сначала добавьте ключ атрибута."}
        </p>
      )}
    </div>
  );
}

function ProductForm({
  data,
  en,
  update,
  navigate,
  product,
}: IStoreProps & { product?: IProduct }) {
  const [photo, setPhoto] = useState(product?.photo);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <form
      className="grid min-w-0 gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const title = String(values.get("title")).trim();
        if (!title) {
          setError(en ? "Enter a name." : "Введите название.");
          return;
        }
        const id = product?.id ?? "item-" + (data.products.length + 1);
        const next: IProduct = {
          id,
          slug: product?.slug ?? id,
          title,
          type: values.get("type") === "service" ? "service" : "product",
          price: String(values.get("price")),
          category: String(values.get("category")),
          attribute: String(values.get("attribute")),
          description: String(values.get("description")).trim(),
          photo,
        };
        update({
          products: product
            ? data.products.map((item) => (item.id === id ? next : item))
            : [next, ...data.products],
        });
        navigate("productDetail", id);
      }}
    >
      <h2 className={styles.title}>
        {product
          ? en
            ? "Edit product"
            : "Редактирование товара"
          : en
            ? "New product"
            : "Новый товар"}
      </h2>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <fieldset className={styles.panel + " grid gap-4"}>
          <label className={field}>
            {en ? "Name" : "Название"}
            <input
              name="title"
              className={styles.field}
              defaultValue={product?.title}
              required
              onChange={() => setError("")}
            />
          </label>
          <label className={field}>
            {en ? "Description" : "Описание"}
            <textarea
              name="description"
              className={styles.textarea}
              rows={5}
              defaultValue={product?.description}
            />
          </label>
          <label className={field}>
            {en ? "Photo" : "Фотография"}
            <input
              type="file"
              disabled={loading}
              className="min-w-0 max-w-full cursor-pointer text-sm font-normal text-muted-foreground file:me-3 file:cursor-pointer file:rounded-xl file:border file:border-border file:bg-muted file:px-3 file:py-3 file:text-foreground"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                if (
                  !["image/jpeg", "image/png", "image/webp"].includes(file.type)
                ) {
                  setError(
                    en
                      ? "Choose JPG, PNG or WebP."
                      : "Выберите JPG, PNG или WebP.",
                  );
                  event.currentTarget.value = "";
                  return;
                }
                setLoading(true);
                const reader = new FileReader();
                reader.onload = () => {
                  setPhoto(String(reader.result));
                  setError("");
                };
                reader.onerror = () =>
                  setError(
                    en
                      ? "Could not read the file."
                      : "Не удалось прочитать файл.",
                  );
                reader.onloadend = () => setLoading(false);
                reader.readAsDataURL(file);
              }}
            />
          </label>
          {photo && (
            <div className="flex items-center gap-3">
              <img
                src={photo}
                alt={en ? "Product preview" : "Фото товара"}
                className="size-24 rounded-xl object-cover"
              />
              <button
                type="button"
                className={styles.plain}
                onClick={() => setPhoto(undefined)}
              >
                {en ? "Remove photo" : "Убрать фото"}
              </button>
            </div>
          )}
        </fieldset>
        <div className="grid min-w-0 gap-4">
          <fieldset className={styles.panel + " grid gap-4"}>
            <label className={field}>
              {en ? "Product type" : "Тип товара"}
              <select
                name="type"
                className={styles.field}
                defaultValue={product?.type ?? "service"}
              >
                <option value="service">
                  {en
                    ? "Service paid upon approval"
                    : "Услуга с оплатой после приёмки"}
                </option>
                <option value="product">
                  {en ? "Physical product" : "Физический товар"}
                </option>
              </select>
            </label>
            <label className={field}>
              {en ? "Unit price, RUB" : "Цена за единицу, ₽"}
              <input
                name="price"
                className={styles.field}
                required
                defaultValue={product?.price}
                placeholder="0,00"
                inputMode="decimal"
                pattern="[0-9]{1,9}([,.][0-9]{1,2})?"
              />
            </label>
          </fieldset>
          <fieldset className={styles.panel + " grid gap-4"}>
            <h3 className="font-semibold">{en ? "Catalogue" : "Каталог"}</h3>
            <label className={field}>
              {en ? "Category" : "Категория"}
              <select
                className={styles.field}
                name="category"
                defaultValue={product?.category ?? ""}
              >
                <option value="">{en ? "No category" : "Без категории"}</option>
                {data.categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className={field}>
              {en ? "Attribute" : "Атрибут"}
              <select
                className={styles.field}
                name="attribute"
                defaultValue={product?.attribute ?? ""}
              >
                <option value="">{en ? "None" : "Не выбран"}</option>
                {data.attributes.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </fieldset>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          type="button"
          className={styles.secondary}
          onClick={() =>
            product
              ? navigate("productDetail", product.id)
              : navigate("products")
          }
        >
          {en ? "Cancel" : "Отмена"}
        </button>
        <button type="submit" className={styles.primary} disabled={loading}>
          {en ? "Save product" : "Сохранить товар"}
        </button>
      </div>
    </form>
  );
}

export function StoreCatalog(props: IStoreProps) {
  const { data, en, page, role, id, navigate } = props;
  if (
    page === "categories" ||
    page === "attributeKeys" ||
    page === "attributes"
  )
    return <Directory {...props} directory={page} />;
  const product = id
    ? data.products.find((item) => item.id === id)
    : data.products[0];
  if (page === "productCreate" || page === "productEdit")
    return (
      <ProductForm
        {...props}
        product={page === "productEdit" ? product : undefined}
      />
    );
  const title = en ? "Store products" : "Товары магазина";
  if (role === "revoked")
    return (
      <section className="grid gap-5">
        <h2 className={styles.title}>{title}</h2>
        {data.products.length ? (
          <ul className="grid min-w-0 gap-4 lg:grid-cols-2">
            {data.products.map((item) => (
              <li
                key={item.id}
                data-module="ecommerce"
                data-model="product"
                data-id={item.id}
                data-variant={variant}
                className={
                  styles.panel +
                  " grid min-w-0 content-start gap-3 [overflow-wrap:anywhere]"
                }
              >
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">
                  {item.description}
                </p>
                <p className="font-semibold tabular-nums">
                  {price(item.price)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {en ? "No products found." : "Товары не найдены."}
          </p>
        )}
      </section>
    );
  if (page === "productDetail" && product)
    return (
      <div className="grid min-w-0 gap-5">
        <section
          className={
            styles.panel + " grid min-w-0 gap-5 [overflow-wrap:anywhere]"
          }
          data-module="ecommerce"
          data-model="product"
          data-id={product.id}
          data-variant={variant}
        >
          <button
            type="button"
            className={styles.plain}
            onClick={() => navigate("products")}
          >
            <ArrowLeft aria-hidden />
            {title}
          </button>
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="grid min-w-0 gap-2">
              <h2 className={styles.title}>{product.title}</h2>
              <p className="text-sm text-muted-foreground">
                {[product.category, product.attribute]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {role === "owner" && (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => navigate("productEdit", product.id)}
              >
                {en ? "Edit product" : "Редактировать товар"}
              </button>
            )}
          </div>
          {product.photo && (
            <img
              src={product.photo}
              alt={product.title}
              className="max-h-64 rounded-xl object-contain"
            />
          )}
          <p className="max-w-prose text-sm leading-6 text-muted-foreground">
            {product.description}
          </p>
          <p className="text-xl font-semibold tabular-nums">
            {price(product.price)}
          </p>
        </section>
        {role !== "employee" && (
          <StoreOrderRows
            en={en}
            data={data}
            navigate={navigate}
            productId={product.id}
          />
        )}
      </div>
    );
  return (
    <StoreRows
      en={en}
      record={{ module: "ecommerce", model: "product" }}
      title={title}
      label={en ? "Product" : "Товар"}
      valueLabel={en ? "Price" : "Цена"}
      placeholder={en ? "Product name or slug" : "Название или адрес товара"}
      empty={en ? "No products yet." : "Товаров пока нет."}
      action={
        role === "owner" && (
          <button
            className={styles.primary}
            type="button"
            onClick={() => navigate("productCreate")}
          >
            <Plus aria-hidden />
            {en ? "Add product" : "Добавить товар"}
          </button>
        )
      }
      rows={data.products.map((item) => ({
        id: item.id,
        title: item.title,
        hint: [
          item.slug,
          item.type === "service"
            ? en
              ? "Service"
              : "Услуга"
            : en
              ? "Physical product"
              : "Физический товар",
          item.category,
        ]
          .filter(Boolean)
          .join(" · "),
        value: price(item.price),
        open: () => navigate("productDetail", item.id),
      }))}
    />
  );
}
