import type { SubjectMeProfileInformationProps } from "./interface";
import {
  defaultRbacUser,
  defaultRbacProfiles,
} from "../../../../../../../../shared";

export const defaultSubjectMeProfileInformationProps: SubjectMeProfileInformationProps =
  {
    user: defaultRbacUser,
    title: "Профиль",
    bio: defaultRbacProfiles[0].description ?? "",
    saveLabel: "Сохранить профиль",
    profile: defaultRbacProfiles[0],
    profiles: defaultRbacProfiles,
    description: "Измените имя, заголовок и описание публичного профиля.",
  };
