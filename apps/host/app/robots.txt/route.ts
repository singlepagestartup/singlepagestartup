import { NEXT_PUBLIC_HOST_SERVICE_URL } from "@sps/shared-utils";
import { contentSignals } from "@sps/shared-configuration";

export const revalidate = 60;
export async function GET() {
  const origin = new URL(NEXT_PUBLIC_HOST_SERVICE_URL).origin;
  const signals = [
    ["search", contentSignals.search],
    ["ai-input", contentSignals.aiInput],
    ["ai-train", contentSignals.aiTrain],
  ].flatMap(([name, value]) =>
    typeof value === "boolean" ? [`${name}=${value ? "yes" : "no"}`] : [],
  );
  const lines = ["User-agent: *", "Allow: /"];

  if (signals.length) {
    lines.push(`Content-Signal: ${signals.join(", ")}`);
  }

  // Page variants supply noindex in HTML. Crawling stays allowed so robots can read it.
  lines.push("", `Sitemap: ${origin}/sitemap.xml`, "");
  return new Response(lines.join("\n"), {
    headers: {
      ...(process.env.NEXT_DEPLOYMENT_ID && {
        "X-SPS-Deployment": process.env.NEXT_DEPLOYMENT_ID,
      }),
      "Cache-Control": "public, max-age=0, s-maxage=60",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
