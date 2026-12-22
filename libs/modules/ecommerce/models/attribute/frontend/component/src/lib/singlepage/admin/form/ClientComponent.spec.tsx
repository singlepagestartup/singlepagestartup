/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useController, type UseFormReturn } from "react-hook-form";
import type { ReactNode } from "react";
import { Component as AdminForm } from "./ClientComponent";
import { Component as AdminV2Form } from "../../admin-v2/form/ClientComponent";
import type { IModel } from "./interface";

const update = jest.fn();
const create = jest.fn();

jest.mock(
  "@sps/ecommerce/models/attribute/sdk/model/src/lib/variants/startup",
  () => ({
    variants: [
      ...jest.requireActual(
        "@sps/ecommerce/models/attribute/sdk/model/src/lib/variants/singlepage",
      ).variants,
      "project-attribute",
    ],
  }),
);

jest.mock("@sps/ecommerce/models/attribute/sdk/client", () => ({
  api: {
    update: () => ({ mutate: update }),
    create: () => ({ mutate: create }),
  },
}));

jest.mock("@sps/shared-frontend-client-hooks", () => ({
  useGetAdminFormState: () => ({ status: "idle" }),
}));

jest.mock(
  "@sps/shared-frontend-components/singlepage/admin/form/Component",
  () => ({
    Component: MockAdminForm,
  }),
);

jest.mock(
  "@sps/shared-frontend-components/singlepage/admin-v2/form/Component",
  () => ({
    Component: MockAdminForm,
  }),
);

jest.mock("@sps/ui-adapter", () => ({
  FormField: MockField,
}));

jest.mock("@sps/shared-ui-shadcn", () => ({
  Tabs: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children: ReactNode }) => (
    <span>{children}</span>
  ),
}));

interface IFormData {
  form: UseFormReturn;
  children: ReactNode;
  onSubmit: (data: unknown) => void;
}

function MockAdminForm({ form, children, onSubmit }: IFormData) {
  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      {children}
      <button type="submit">Save</button>
    </form>
  );
}

interface IFieldProps {
  form: UseFormReturn;
  label: string;
  name: string;
  type: string;
  options?: string[][];
}

function MockField({ form, label, name, type, options }: IFieldProps) {
  const { field } = useController({ name, control: form.control });
  const value = typeof field.value === "string" ? field.value : "";
  if (type === "select") {
    return (
      <label>
        {label}
        <select {...field} value={value}>
          {options?.map(([optionValue, optionLabel]) => (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <label>
      {label}
      {type === "textarea" ? (
        <textarea {...field} value={value} />
      ) : (
        <input {...field} value={value} />
      )}
    </label>
  );
}

const attribute: IModel = {
  id: "f9caad87-19c5-4dab-ab8f-a3942b77b31b",
  createdAt: new Date("2026-11-26T00:00:00.000Z"),
  updatedAt: new Date("2026-11-26T00:00:00.000Z"),
  adminTitle: "Price calculation formula",
  slug: "price-calculation-formula",
  variant: "default",
  string: { en: "Price", ru: "Цена" },
  formula: "unit_price * quantity",
  bankPrice: null,
  number: null,
  boolean: null,
  date: null,
  datetime: null,
};

beforeEach(() => {
  update.mockClear();
  create.mockClear();
});

describe.each([
  [
    "Admin",
    (data?: IModel) => (
      <AdminForm
        language="en"
        variant="admin-form"
        isServer={false}
        data={data}
      />
    ),
  ],
  [
    "Admin v2",
    (data?: IModel) => (
      <AdminV2Form
        language="en"
        variant="admin-v2-form"
        isServer={false}
        data={data}
      />
    ),
  ],
] as const)("%s attribute form", (_, form) => {
  it("keeps the existing selections and saves a project variant from the public SDK registry", async () => {
    render(form(attribute));
    const select = screen.getByRole("combobox", {
      name: "Variant",
    }) as HTMLSelectElement;
    expect(Array.from(select.options, (option) => option.value)).toEqual([
      "hidden",
      "default",
      "bank-price",
      "project-attribute",
    ]);
    expect(select.value).toBe("default");
    fireEvent.change(select, { target: { value: "project-attribute" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: attribute.id,
        data: expect.objectContaining({ variant: "project-attribute" }),
      }),
    );
  });

  it("edits the formula in one field and preserves translations", async () => {
    const { container } = render(form(attribute));
    const formula = screen.getByRole("textbox", { name: "Formula" });
    expect((formula as HTMLTextAreaElement).value).toBe(attribute.formula);
    expect(container.querySelectorAll("[data-formula-parameter]")).toHaveLength(
      2,
    );
    const expression = "unit_price * quantity + 2";
    fireEvent.change(formula, { target: { value: expression } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: attribute.id,
        data: expect.objectContaining({
          formula: expression,
          string: attribute.string,
        }),
      }),
    );
  });

  it("creates an ordinary attribute with translations and no formula", async () => {
    render(form());
    fireEvent.change(screen.getByRole("textbox", { name: "English" }), {
      target: { value: "Red" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          formula: null,
          string: expect.objectContaining({ en: "Red" }),
        }),
      }),
    );
  });
});
