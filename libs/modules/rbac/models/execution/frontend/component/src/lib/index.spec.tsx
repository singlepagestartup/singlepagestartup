import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";

jest.mock("server-only", () => ({}));

jest.mock("./singlepage/admin-v2/details", () => ({
  variant: "admin-v2-details",
  Component: () => <p>Base details</p>,
}));

jest.mock("./singlepage/admin-v2/table", () => ({
  variant: "admin-v2-table",
  Component: () => <p>Base table</p>,
}));

jest.mock("./startup/variants", () => ({
  variants: {
    "admin-v2-details": ({ executionId }: { executionId: string }) => (
      <p>Project details {executionId}</p>
    ),
    "project-execution-summary": ({ heading }: { heading: string }) => (
      <h1>{heading}</h1>
    ),
  },
}));

it("uses the project's override of the execution details variant", () => {
  const markup = renderToStaticMarkup(
    <Execution
      variant="admin-v2-details"
      language="en"
      isServer={false}
      executionId="run-1"
    />,
  );

  expect(markup).toBe("<p>Project details run-1</p>");
});

it("keeps the inherited execution table available when overriding details", () => {
  const markup = renderToStaticMarkup(
    <Execution variant="admin-v2-table" language="en" isServer={false} />,
  );
  expect(markup).toBe("<p>Base table</p>");
});

it("selects an execution variant introduced by the project", () => {
  // The Jest Startup registry adds a variant outside this checkout's types.
  const ProjectExecution = Execution as unknown as ComponentType<{
    variant: "project-execution-summary";
    language: string;
    isServer: false;
    heading: string;
  }>;

  const markup = renderToStaticMarkup(
    <ProjectExecution
      variant="project-execution-summary"
      language="en"
      isServer={false}
      heading="Recent runs"
    />,
  );

  expect(markup).toBe("<h1>Recent runs</h1>");
});

it("keeps unregistered execution variants empty", () => {
  const markup = renderToStaticMarkup(
    <Execution
      variant={"constructor" as "admin-v2-table"}
      language="en"
      isServer={false}
    />,
  );

  expect(markup).toBe("");
});
