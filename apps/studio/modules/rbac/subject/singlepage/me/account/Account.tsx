"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { IAccountProfile } from "../../../../../social/profile";
import type { RbacStudioAuthUser } from "../../../../shared";

export interface IStudioAccount {
  isAdmin?: boolean;
  subject?: { id: string; slug: string };
  profile?: IAccountProfile;
  email?: string;
}
export interface IAccountContext {
  account: IStudioAccount;
  signedIn?: boolean;
  user?: RbacStudioAuthUser;
  onSignIn?: (email: string) => void;
  onSignOut?: () => void;
  onOpenProfile?: () => void;
  onProfileChange?: (
    updates: Partial<Omit<RbacStudioAuthUser, "email">>,
  ) => void;
  onEmailChange?: (email: string) => void;
}
const AccountContext = createContext<IAccountContext>({
  account: {},
});
const ignoreAction = () => {};
export function AccountProvider({
  account,
  signedIn,
  user,
  onSignIn,
  onSignOut,
  onOpenProfile,
  onProfileChange,
  onEmailChange,
  children,
}: IAccountContext & { children: ReactNode }) {
  return (
    <AccountContext.Provider
      value={{
        account,
        signedIn,
        user,
        onSignIn,
        onSignOut,
        onOpenProfile,
        onProfileChange,
        onEmailChange,
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}

/** Presentation data and callbacks supplied by the current example. */
export function useStudioAccount() {
  const context = useContext(AccountContext);
  return {
    account: context.account,
    user: context.user,
    signedIn: context.signedIn ?? Boolean(context.account.profile),
    signIn: context.onSignIn ?? ignoreAction,
    signOut: context.onSignOut ?? ignoreAction,
    openProfile: context.onOpenProfile,
    updateProfile: context.onProfileChange ?? ignoreAction,
    updateEmail: context.onEmailChange ?? ignoreAction,
  };
}
