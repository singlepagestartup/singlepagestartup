import type { Tree } from "@nx/devkit";
import { synchronizeContentRegistries } from "../../utils/service-registries";

export default function generator(tree: Tree) {
  synchronizeContentRegistries(tree);
}
