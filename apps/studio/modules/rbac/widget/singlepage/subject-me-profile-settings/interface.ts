export const variant = "subject-me-profile-settings";

export interface SubjectMeProfileSettingsProps {
  variant?: "subject-me-profile-settings";
  language?: "en" | "ru";
  initialSection?: "profile" | "sign-in" | "data";
  profileId?: string;
}

type IVariantInputs = NonNullable<SubjectMeProfileSettingsProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "subject-me-profile-settings";
}

export interface IComponentPropsExtended extends IComponentProps {}
