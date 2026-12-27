import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model/src/lib/route";
import { Service as ProfileGrants } from "../../../../startup/social-module/profile/grants";
import type { Service as SubjectService } from "../../../index";
import type { Repository } from "../../../../../repository";

export interface IEnsureProps {
  subjectId: string;
}

export class Service {
  constructor(readonly service: SubjectService) {}

  private async ensureEntity(props: {
    service: {
      find: (props: any) => Promise<any[]>;
      create: (props: any) => Promise<any>;
    };
    filters: { column: string; method: "eq"; value: string }[];
    data: Record<string, unknown>;
  }) {
    const find = () =>
      props.service.find({
        params: { filters: { and: props.filters }, limit: 2 },
      });
    const existing = await find();
    if (existing.length > 1)
      throw new Error(
        "Data integrity error. Multiple records match one Subject profile ownership grant",
      );
    if (existing[0]) return existing[0];
    try {
      return await props.service.create({ data: props.data });
    } catch (error) {
      const concurrent = await find();
      if (concurrent.length === 1) return concurrent[0];
      throw error;
    }
  }

  async ensure({ subjectId }: IEnsureProps) {
    return (this.service.repository as Repository).withSubjectLock(
      { subjectId },
      () => this.ensureLocked({ subjectId }),
    );
  }

  private async ensureLocked({ subjectId }: IEnsureProps) {
    const subject = await this.service.findById({ id: subjectId });
    if (
      !subject ||
      subject.variant === "agent" ||
      subject.variant === "anonymous"
    )
      throw new Error("Authorization error. A registered Subject is required");
    const identities = await this.service.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    if (!identities.length)
      throw new Error("Authorization error. Sign in to manage profiles");

    const { role: roleService, subjectsToRoles } = this.service.module;
    const { permission, rolesToPermissions } = roleService.module;
    const grants = new ProfileGrants({
      role: roleService,
      subjectsToRoles,
      permission,
      rolesToPermissions,
    });
    const assigned = await grants.assigned(subjectId);
    const path = `${subjectRoute}/${subjectId}/social-module/profiles`;
    const prefix = `${path}/[social.profiles.id]/chats/[social.chats.id]/profiles/`;
    for (const grant of assigned) {
      if (grant.method !== "GET" || !grant.path?.startsWith(prefix)) continue;
      const profileId = grant.path.slice(prefix.length).split("/")[0];
      if (
        !UUID_VALUE_REGEX.test(profileId) ||
        grant.path !== `${prefix}${profileId}/knowledge/sources`
      )
        continue;
      if (!(await grants.exclusive(subjectId, [grant.roleId]))) continue;
      const assistant = await this.service.modules.social.profile.findById({
        id: profileId,
      });
      if (assistant?.variant !== "artificial-intelligence") continue;
      await this.ensureEntity({
        service: this.service.module.subjectsToSocialModuleProfiles,
        filters: [
          { column: "subjectId", method: "eq", value: subjectId },
          { column: "socialModuleProfileId", method: "eq", value: profileId },
        ],
        data: {
          subjectId,
          socialModuleProfileId: profileId,
          variant: "assistant",
        },
      });
    }

    const links = await this.service.module.subjectsToSocialModuleProfiles.find(
      {
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subjectId }],
          },
        },
      },
    );
    let profiles;
    if (links.length) {
      profiles = await this.service.modules.social.profile.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: links.map((link) => link.socialModuleProfileId),
              },
            ],
          },
        },
      });
    } else {
      profiles = [];
    }
    for (const link of links) {
      if (
        link.variant === "default" &&
        profiles.some(
          (profile) =>
            profile.id === link.socialModuleProfileId &&
            profile.variant === "artificial-intelligence",
        )
      )
        await this.service.module.subjectsToSocialModuleProfiles.update({
          id: link.id,
          data: { ...link, variant: "assistant" },
        });
    }
    const ownerLinkedIds = new Set(
      links
        .filter((link) => link.variant === "default")
        .map((link) => link.socialModuleProfileId),
    );
    const ownedProfiles = profiles.filter((profile) =>
      ownerLinkedIds.has(profile.id),
    );
    const defaultProfiles = ownedProfiles.filter(
      (profile) => profile.variant === "default",
    );
    const candidates = defaultProfiles.length
      ? defaultProfiles
      : ownedProfiles.filter((profile) => profile.variant === "telegram");
    const existingRole = await grants.exclusive(
      subjectId,
      assigned
        .filter((item) => item.method === "GET" && item.path === path)
        .map((item) => item.roleId),
    );
    const matches = candidates.filter((profile) =>
      assigned.some(
        (item) =>
          item.roleId === existingRole?.id &&
          item.method === "PATCH" &&
          item.path === `${path}/${profile.id}`,
      ),
    );
    const personal =
      candidates.length === 1
        ? candidates[0]
        : matches.length === 1
          ? matches[0]
          : undefined;
    if (!personal && candidates.length > 1) {
      throw new Error(
        "Data integrity error. A Subject must have one personal profile",
      );
    }
    const profile =
      personal ??
      (await this.ensureEntity({
        service: {
          find: (props) => this.service.modules.social.profile.find(props),
          create: (props) => this.service.modules.social.profile.create(props),
        },
        filters: [
          { column: "slug", method: "eq", value: `subject-${subjectId}` },
        ],
        data: {
          slug: `subject-${subjectId}`,
          variant: "default",
          title: { en: subject.slug || "My account" },
        },
      }));
    const profileOwners =
      await this.service.module.subjectsToSocialModuleProfiles.find({
        params: {
          filters: {
            and: [
              {
                column: "socialModuleProfileId",
                method: "eq",
                value: profile.id,
              },
            ],
          },
        },
      });
    if (
      !["default", "telegram"].includes(profile.variant) ||
      profileOwners.some((link) => link.subjectId !== subjectId)
    )
      throw new Error(
        "Data integrity error. The personal profile belongs to another Subject",
      );
    await this.ensureEntity({
      service: this.service.module.subjectsToSocialModuleProfiles,
      filters: [
        { column: "subjectId", method: "eq", value: subjectId },
        { column: "socialModuleProfileId", method: "eq", value: profile.id },
      ],
      data: {
        subjectId,
        socialModuleProfileId: profile.id,
        variant: "default",
      },
    });

    const role =
      existingRole ??
      (await roleService.create({
        data: {
          slug: `subject-${subjectId}-profiles-owner`,
          title: `Own social profiles for Subject ${subjectId}`,
          variant: "default",
          availableOnRegistration: false,
        },
      }));
    const permissions: Record<string, unknown>[] = [];
    const descriptors = [
      { method: "GET", path: `${subjectRoute}/${subjectId}` },
      {
        method: "GET",
        path: `${subjectRoute}/${subjectId}/billing-module/balance`,
      },
      { method: "GET", path },
      { method: "GET", path: `${subjectRoute}/${subjectId}/identities` },
      { method: "PATCH", path: `${path}/${profile.id}` },
      { method: "POST", path: `${path}/${profile.id}/avatar` },
      { method: "GET", path: `${path}/${profile.id}/avatar` },
      {
        method: "GET",
        path: `${path}/${profile.id}/knowledge/sources/personal`,
      },
      {
        method: "POST",
        path: `${path}/${profile.id}/knowledge/sources/personal`,
      },
      {
        method: "PATCH",
        path: `${path}/${profile.id}/knowledge/sources/personal/[knowledge.sources.id]`,
      },
      ...identities.flatMap((identity) => [
        {
          method: "PATCH",
          path: `${subjectRoute}/${subjectId}/identities/${identity.identityId}`,
        },
        {
          method: "POST",
          path: `${subjectRoute}/${subjectId}/identities/${identity.identityId}/email-change/code`,
        },
        {
          method: "POST",
          path: `${subjectRoute}/${subjectId}/identities/${identity.identityId}/email-change/verify`,
        },
      ]),
    ];
    for (const { method, path: permissionPath } of descriptors) {
      const permission = await this.ensureEntity({
        service: this.service.module.role.module.permission,
        filters: [
          { column: "path", method: "eq", value: permissionPath },
          { column: "method", method: "eq", value: method },
          { column: "type", method: "eq", value: "HTTP" },
        ],
        data: {
          path: permissionPath,
          method,
          type: "HTTP",
          variant: "default",
        },
      });
      await this.ensureEntity({
        service: this.service.module.role.module.rolesToPermissions,
        filters: [
          { column: "roleId", method: "eq", value: role.id },
          { column: "permissionId", method: "eq", value: permission.id },
        ],
        data: {
          roleId: role.id,
          permissionId: permission.id,
          variant: "default",
        },
      });
      permissions.push(permission);
    }
    await this.ensureEntity({
      service: this.service.module.subjectsToRoles,
      filters: [
        { column: "subjectId", method: "eq", value: subjectId },
        { column: "roleId", method: "eq", value: role.id },
      ],
      data: { subjectId, roleId: role.id, variant: "default" },
    });
    return { profile, role, permissions };
  }
}
