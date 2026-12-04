import { Skeleton } from "./Skeleton";
import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
import { Component as SlidersToSlides } from "@sps/website-builder/relations/sliders-to-slides/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <SlidersToSlides
      language={props.language}
      isServer={props.isServer}
      variant="find"
      skeleton={<Skeleton />}
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "sliderId",
                method: "eq",
                value: props.data.id,
              },
            ],
          },
        },
      }}
    >
      {({ data }) => {
        return (
          <ClientComponent
            isServer={props.isServer}
            variant={props.variant}
            data={props.data}
            language={props.language}
            className={props.className}
            navigation={props.navigation}
            slides={data
              ?.toSorted(
                (a, b) =>
                  a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
              )
              .map((entity) => {
                return {
                  id: entity.id,
                  content: (
                    <SlidersToSlides
                      key={entity.id}
                      isServer={props.isServer}
                      variant={entity.variant as any}
                      dataSource="props"
                      data={entity}
                      language={props.language}
                    />
                  ),
                };
              })}
          />
        );
      }}
    </SlidersToSlides>
  );
}
