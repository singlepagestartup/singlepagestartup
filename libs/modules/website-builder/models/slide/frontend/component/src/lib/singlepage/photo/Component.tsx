import { cn } from "@sps/shared-frontend-client-utils";
import { Component as SlidesToFileStorageModuleFiles } from "@sps/website-builder/relations/slides-to-file-storage-module-files/frontend/component";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="website-builder"
      data-model="slide"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "flex aspect-[16/10] w-full min-w-0 items-center overflow-hidden bg-muted",
        props.data.className,
        props.className,
      )}
    >
      <SlidesToFileStorageModuleFiles
        language={props.language}
        isServer={props.isServer}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [{ column: "slideId", method: "eq", value: props.data.id }],
            },
            orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
          },
        }}
      >
        {({ data }) =>
          data
            ?.slice(0, 1)
            .map((link) => (
              <SlidesToFileStorageModuleFiles
                key={link.id}
                language={props.language}
                isServer={props.isServer}
                dataSource="props"
                data={link}
                variant="default"
                className="h-full"
              />
            ))
        }
      </SlidesToFileStorageModuleFiles>
    </div>
  );
}
