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

  async owns(subjectId: string, profileId: string) {
    const [profile, links] = await Promise.all([
      this.service.modules.social.profile.findById({ id: profileId }),
      this.service.module.subjectsToSocialModuleProfiles.find({
        params: {
          filters: {
            and: [
              {
                column: "socialModuleProfileId",
                method: "eq",
                value: profileId,
              },
            ],
          },
          limit: 2,
        },
      }),
    ]);
    return (
      !!profile &&
      ["default", "telegram"].includes(profile.variant) &&
      links.length === 1 &&
      links[0].variant === "default" &&
      links[0].subjectId === subjectId
    );
  }

  async assertOwner(subjectId: string, profileId: string) {
    if (!(await this.owns(subjectId, profileId)))
      throw new Error("Not Found error. The personal profile is unavailable");
  }

  async update(subjectId: string, id: string, data: Record<string, unknown>) {
    return (this.service.repository as Repository).withSubjectLock(
      { subjectId, savepoint: true },
      async () => {
        await this.assertOwner(subjectId, id);
        const profile = await this.service.modules.social.profile.update({
          id,
          data,
        });
        if (!profile)
          throw new Error(
            "Not Found error. The personal profile is unavailable",
          );
        return profile;
      },
    );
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
    let profile = candidates.length === 1 ? candidates[0] : undefined;
    if (!candidates.length) {
      const slug = `subject-${subjectId}`;
      const reserved = await this.service.modules.social.profile.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: slug }] },
          limit: 1,
        },
      });
      if (reserved.length)
        throw new Error(
          "Data integrity error. The reserved profile is unlinked or belongs to another Subject",
        );
      profile = await this.service.modules.social.profile.create({
        data: {
          slug,
          variant: "default",
          title: { en: subject.slug || "My account" },
        },
      });
      await this.service.module.subjectsToSocialModuleProfiles.create({
        data: {
          subjectId,
          socialModuleProfileId: profile.id,
          variant: "default",
        },
      });
    }
    if (profile) await this.assertOwner(subjectId, profile.id);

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
      ...(profile
        ? [
            { method: "GET", path: `${path}/${profile.id}/avatar` },
            {
              method: "GET",
              path: `${path}/${profile.id}/knowledge/sources/personal`,
            },
          ]
        : []),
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
