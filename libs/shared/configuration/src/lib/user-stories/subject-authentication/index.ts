import { redirect as singlepage } from "./singlepage";
import { redirect as startup } from "./startup";

export const userStory = { redirect: { ...singlepage, ...startup } };
