import type { SubjectMeDeleteProps } from "./interface";
import { defaultRbacSubject } from "../../../../../shared";

export const defaultSubjectMeDeleteProps: SubjectMeDeleteProps = {
  title: "Danger Zone",
  description:
    "This preview shows the account removal action. It does not delete your account.",
  actionLabel: "Delete account",
  subject: defaultRbacSubject,
};
