import { z } from "zod";
import { definePrompt } from "../../../registrations";
import { createSolveSpsTaskPrompt } from "../../../../lib/guidance";

export const solveSinglePageStartupTaskPrompt = definePrompt(
  "solve-singlepagestartup-task",
  {
    title: "Solve a SinglePageStartup task safely",
    description:
      "Prepare an AI model to classify and solve a SinglePageStartup task using project guidance, entity discovery, explicit relations, impact checks, and verified mutations.",
    argsSchema: {
      task: z.string().min(1).describe("The SinglePageStartup task to solve"),
    },
  },
  ({ task }) => {
    return {
      description: "SinglePageStartup task-solving workflow",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: createSolveSpsTaskPrompt(task),
          },
        },
      ],
    };
  },
);
