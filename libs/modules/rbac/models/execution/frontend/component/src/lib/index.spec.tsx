import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";

jest.mock("./singlepage/admin-v2-records", () => ({
  variant: "admin-v2-records",
  Component: () => <p>Base records</p>,
}));

jest.mock("./startup/variants", () => ({
  variants: {
    "admin-v2-records": ({ executionId }: { executionId: string }) => (
      <p>Project records {executionId}</p>
    ),
    "project-execution-summary": ({ heading }: { heading: string }) => (
      <h1>{heading}</h1>
    ),
  },
}));

it("uses the project's override of the execution records variant", () => {
  const markup = renderToStaticMarkup(
    <Execution
      variant="admin-v2-records"
      language="en"
      isServer={false}
      executionId="run-1"
    />,
  );

  expect(markup).toBe("<p>Project records run-1</p>");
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
      variant={"constructor" as "admin-v2-records"}
      language="en"
      isServer={false}
    />,
  );

  expect(markup).toBe("");
});
