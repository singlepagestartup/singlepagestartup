import type { Service as AuthorArticles, IProfileScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute({ subjectId, profileId }: IProfileScope) {
    await this.articles.assertActor(subjectId);
    const [profile] = await this.articles.ownedProfiles(subjectId, profileId);
    if (!profile || profile.id !== profileId) {
      throw new Error("Not Found error. Author profile is unavailable");
    }
    return profile;
  }
}
