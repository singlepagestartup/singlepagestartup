import type { Service as Publications, IProfileScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute({ subjectId, profileId }: IProfileScope) {
    await this.publications.assertActor(subjectId);
    const [profile] = await this.publications.ownedProfiles(
      subjectId,
      profileId,
    );
    if (!profile || profile.id !== profileId) {
      throw new Error("Not Found error. Author profile is unavailable");
    }
    return profile;
  }
}
