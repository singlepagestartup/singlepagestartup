import { IComponentProps } from "./interface";
import {
  getAdminRoutePath,
  isAdminRoute,
} from "@sps/shared-frontend-client-utils";
import { Component as Button } from "./button";
import { Component as ButtonsArray } from "./buttons-array";
import { Component as Feature } from "./feature";
import { Component as Logotype } from "./logotype";
import { Component as Slide } from "./slide";
import { Component as Slider } from "./slider";
import { Component as Widget } from "./widget";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "website-builder");
  const isOverviewRoute = getAdminRoutePath(props.url) === "/website-builder";

  if (!isCurrentModule) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Button
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <ButtonsArray
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Feature
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Logotype
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Slide
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Slider
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Widget
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
          </div>
        ) : null}

        <Button
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <ButtonsArray
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Feature
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Logotype
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Slide
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Slider
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Widget
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
          protectedWidgets={props.protectedWidgets}
        />
      </div>
    </main>
  );
}
