import type { IComponentProps } from "./interface";
import { variants } from "./singlepage/variants";

export function AdminV2Transaction(props: IComponentProps) {
  switch (props.variant) {
    case "admin-v2-card": {
      const Card = variants[props.variant];
      return <Card {...props} />;
    }
    case "admin-v2-sidebar-item": {
      const SidebarItem = variants[props.variant];
      return <SidebarItem {...props} />;
    }
    case "admin-v2-table": {
      const Table = variants[props.variant];
      return <Table {...props} />;
    }
    case "admin-v2-details": {
      const Details = variants[props.variant];
      return <Details {...props} />;
    }
  }
}
