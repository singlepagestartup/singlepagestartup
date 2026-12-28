# Social Skill

`social.skill` stores reusable instructions that can be linked to one or more
social profiles through `profiles-to-skills`.

A skill has no draft, active, or archived lifecycle. A persisted skill exists
and is available to its linked profiles; removing it uses the model's delete
flow. The relation controls which profiles can use the skill.

## Fields

- `title` and `adminTitle` identify the skill.
- `slug` is the stable command identifier used by chat skill mentions.
- `description` contains the reusable instructions.
- `variant` selects the rendering variant.
- `className` provides the standard optional Tailwind class extension.

## AI Chat skills

People create and link Skills through the scoped API. A chat request can use a
linked skill by including its `/skill-slug` command.

The profile manager can browse and link shared `default` skills. An explicit
record GET policy limits the catalogue to that audience. Removing a grant
keeps the restriction in place. The catalogue excludes hidden skills, skills
with an `owner` link and legacy commands reserved for another profile.

Creating a skill through the chat sets `social.skill.variant` to `private` and
the `profiles-to-skills` link to `owner`. An edit requires this profile to have
the only active link to the skill and that link to be `owner`. Unlinking a
private skill keeps its instructions out of the catalogue.

For an older skill, inspect the active links by `skillId` and confirm its origin
from the project records. When the evidence identifies one profile as the
author and sole user, set the skill to `private` and its link to `owner`
through Admin. Keep shared links at `default`. The Profile ID in a reserved
command limits where the command may be used. The `owner` link determines
who may edit the instructions.
