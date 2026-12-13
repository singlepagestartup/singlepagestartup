import { artifacts, cacheControl } from "../../artifact";

export const dynamic = "force-static";
export const dynamicParams = false;

interface IContext {
  params: Promise<{ skill: string }>;
}

export function generateStaticParams() {
  return Array.from(artifacts.keys(), (skill) => ({ skill }));
}

export function GET(_request: Request, context: IContext) {
  return skillResponse(context, "GET");
}

export function HEAD(_request: Request, context: IContext) {
  return skillResponse(context, "HEAD");
}

async function skillResponse(context: IContext, method: "GET" | "HEAD") {
  const { skill } = await context.params;
  const artifact = artifacts.get(skill);
  if (!artifact) return new Response(null, { status: 404 });

  return new Response(method === "GET" ? artifact.markdown : null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": cacheControl,
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
