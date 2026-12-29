import { Component as Page } from "@sps/host/models/page/frontend/component";
import type { IExternalWidgetProps } from "../interface";
import { Component as SocialModuleWidget } from "@sps/social/models/widget/frontend/component";
export function Component(props: IExternalWidgetProps) {
  return (
    <Page
      language={props.language}
      isServer={props.isServer}
      variant="url-segment-values"
      url={props.url}
    >
      {({ data: routeParams }) => (
        <SocialModuleWidget
          language={props.language}
          isServer={props.isServer}
          variant="find-by-id"
          id={props.data.externalWidgetId}
        >
          {({ data: entity }) =>
            entity ? (
              <SocialModuleWidget
                key={entity.id}
                isServer={props.isServer}
                dataSource="props"
                data={entity}
                language={props.language}
                profileSlug={routeParams?.["social.profiles.slug"]}
                profileId={routeParams?.["social.profiles.id"]}
                variant={entity.variant as any}
              />
            ) : null
          }
        </SocialModuleWidget>
      )}
    </Page>
  );
}
