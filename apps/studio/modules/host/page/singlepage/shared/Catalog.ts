import { resolveFrameworkLink } from "../framework/navigation";

export function catalogHref(path: string) {
  const destination = resolveFrameworkLink(path);
  return typeof destination === "string" ? destination : destination.href;
}
