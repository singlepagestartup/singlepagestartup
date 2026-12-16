import { authorization } from "..";

export function util(props?: Record<string, any>) {
  const headers =
    props instanceof Headers || Array.isArray(props)
      ? Object.fromEntries(new Headers(props))
      : { ...props };
  const session = authorization.headers();
  if (session.Authorization) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === "authorization") delete headers[key];
    }
  }

  return { "X-SPS-Consistency": "1", ...headers, ...session };
}
