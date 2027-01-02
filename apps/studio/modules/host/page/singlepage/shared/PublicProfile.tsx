"use client";

import { useStudioAccount } from "../../../../rbac/subject/singlepage/me/account/Account";
import { Component as SocialModuleProfile } from "../../../../social/profile";

export const publicProfilePath = "/authors/[social.profiles.id]";

export function PublicProfile() {
  const { account, user } = useStudioAccount();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <SocialModuleProfile
        variant="author-overview-default"
        id={account.profile?.id}
        name={account.profile?.title}
        avatar={account.profile?.avatar}
        handle={user?.slug}
        subtitle={user?.role}
        description={user?.description}
      />
    </div>
  );
}
