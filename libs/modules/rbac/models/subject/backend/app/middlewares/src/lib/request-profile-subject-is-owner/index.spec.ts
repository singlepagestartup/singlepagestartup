/**
 * Given an authenticated participant who also manages an assistant,
 * when they post using a profile from the chat,
 * then only their own active human identity can appear as sender.
 */
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { RBAC_JWT_SECRET } from "@sps/shared-utils";
import { Middleware } from "./index";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "chat-authorship-test",
  RBAC_SECRET_KEY: "chat-operator-test",
}));
it.each([
  { edge: "default", profile: "default", actor: "me", status: 201 },
  { edge: "default", profile: "telegram", actor: "me", status: 201 },
  {
    edge: "assistant",
    profile: "artificial-intelligence",
    actor: "me",
    status: 404,
  },
  { edge: "assistant", profile: "default", actor: "me", status: 404 },
  {
    edge: "default",
    profile: "artificial-intelligence",
    actor: "me",
    status: 404,
  },
  { edge: "hidden", profile: "default", actor: "me", status: 404 },
  { edge: "default", profile: "default", actor: "another", status: 404 },
])(
  "returns $status for a $profile sender with a $edge link to $actor",
  async ({ edge, profile, actor, status }) => {
    const service = {
      module: {
        subjectsToSocialModuleProfiles: {
          find: async () => [
            {
              subjectId: actor,
              socialModuleProfileId: "chosen",
              variant: edge,
            },
          ],
        },
      },
      modules: {
        social: {
          profile: {
            findById: async () => ({ id: "chosen", variant: profile }),
          },
        },
      },
    };
    const sent: string[] = [];
    const chat = new Hono().post(
      "/:id/profiles/:socialModuleProfileId/messages",
      new Middleware(service).init({
        activeProfileOnly: true,
        activeSubjectId: async () => "me",
      }),
      (c) => {
        sent.push(c.req.param("socialModuleProfileId")!);
        return c.json({ sent: true }, 201);
      },
    );
    const token = await signJwt(
      { subjectId: "me", type: "access", lifetimeInSeconds: 60 },
      RBAC_JWT_SECRET!,
    );
    const response = await chat.request("/me/profiles/chosen/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(status);
    expect(sent).toEqual(status === 201 ? ["chosen"] : []);
  },
);
