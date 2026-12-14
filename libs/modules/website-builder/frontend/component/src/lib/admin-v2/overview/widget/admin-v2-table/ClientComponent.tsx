"use client";

import { Component as ParentComponent } from "@sps/website-builder/models/widget/frontend/component";
import { isAdminRoute } from "@sps/shared-frontend-client-utils";
import { IComponentProps } from "./interface";
import { Component as AdminForm } from "../admin-v2-form";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";

export function Component(props: IComponentProps) {
  const isActive = isAdminRoute(props.url, "website-builder", "widget");

  if (!isActive) {
    return null;
  }

  const isRussian = props.language.split("-")[0] === "ru";
  const publicWidgets = (
    <ParentComponent
      language={props.language}
      isServer={false}
      variant="admin-v2-table"
      adminForm={(props) => {
        return (
          <AdminForm
            language={props.language}
            isServer={false}
            data={props.data}
            variant="admin-v2-form"
          />
        );
      }}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Widget</h1>
      {props.protectedWidgets ? (
        <Tabs defaultValue="public">
          <TabsList aria-label={isRussian ? "Виджеты" : "Widgets"}>
            <TabsTrigger value="public">
              {isRussian ? "Публичные" : "Public"}
            </TabsTrigger>
            <TabsTrigger value="protected">
              {isRussian ? "Защищённые" : "Protected"}
            </TabsTrigger>
          </TabsList>
          <TabsContent
            value="public"
            forceMount
            className="data-[state=inactive]:hidden"
          >
            {publicWidgets}
          </TabsContent>
          <TabsContent value="protected">{props.protectedWidgets}</TabsContent>
        </Tabs>
      ) : (
        publicWidgets
      )}
    </div>
  );
}
