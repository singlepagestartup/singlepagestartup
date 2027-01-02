import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant, type IComponentProps } from "./interface";

function store(screen: IComponentProps["screen"]) {
  return renderToStaticMarkup(
    <Page variant={variant} language="en" screen={screen} />,
  );
}

test("the store routes render the same registered catalog models as the offer form", () => {
  for (const [screen, model] of [
    ["categories", "category"],
    ["categoryEdit", "category"],
    ["categoryDetail", "category"],
    ["attributeKeys", "attribute-key"],
    ["attributeKeyEdit", "attribute-key"],
    ["attributeKeyDetail", "attribute-key"],
    ["attributes", "attribute"],
    ["attributeEdit", "attribute"],
    ["attributeDetail", "attribute"],
    ["products", "product"],
    ["productEdit", "product"],
    ["productDetail", "product"],
  ] as const) {
    const view = screen.endsWith("Edit")
      ? "form"
      : screen.endsWith("Detail")
        ? "overview"
        : "list";
    expect(store(screen), screen).toContain(
      'data-ds-block="ecommerce.' + model + ".store-" + view + '"',
    );
  }
  const offer = store("productCreate");
  for (const block of [
    "ecommerce.product.store-form",
    "ecommerce.category.store-select",
    "ecommerce.attribute.store-select",
    "website-builder.widget.store-editor",
  ])
    expect(offer).toContain('data-ds-block="' + block + '"');
  expect(store("attributeEdit")).toContain(
    'data-ds-block="ecommerce.attribute-key.store-select"',
  );
  expect(store("attributeKeyDetail")).toContain(
    'data-ds-block="ecommerce.attribute.store-values"',
  );
});

test("store orders, staff, workflow and conversation panels use the owning models", () => {
  const order = store("orderDetail");
  for (const id of [
    "ecommerce.order.store-overview",
    "billing.invoice.order-record",
    "billing.payment-intent.order-record",
    "billing.transaction.order-record",
    "file-storage.file.order-record",
    "social.chat.chat-overview-default",
    "crm.task.store-list",
  ])
    expect(order, id).toContain('data-ds-block="' + id + '"');
  const staff = store("employeeDetail");
  for (const id of [
    "rbac.subject.store-employee-overview",
    "social.chat.chat-overview-default",
    "crm.task.store-list",
  ])
    expect(staff, id).toContain('data-ds-block="' + id + '"');
  expect(store("taskDetail")).toContain('data-ds-block="crm.task.task-detail"');
  expect(store("funnelEdit")).toContain(
    'data-ds-block="crm.stage.workflow-editor"',
  );
});
