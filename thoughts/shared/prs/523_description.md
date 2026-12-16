## Summary

New password registrations require a six-digit email code. Existing users keep their passwords, account IDs and linked Google sign-in methods. A missing verification date does not block sign-in.

Closes #280.

## Changes

- Request a code through `POST /api/rbac/subjects/authentication/email-and-password/registration/code`. Submit the challenge ID and code with the password to the existing registration endpoint. Successful registration still returns HTTP 201 and the token pair.
- Activate each challenge after SES accepts the message. Keep keyed hashes in RBAC Action, expire codes after ten minutes and consume each code on the first well-formed attempt in its original context.
- Add a nullable `sps_rc_identity.email_verified_at` timestamp without a backfill. Resolve returning Google users by the saved provider ID. Linking another sign-in method requires the owner's session and proof of mailbox ownership.
- Update the SDKs, registration and settings forms, Studio previews, OpenAPI and administrator setup. Show invalid-code feedback below the submit button, highlight the field label and display one toast. Restore the recovery and reset forms by updating four saved Widget variants.
- Name Studio authentication variants by layout. Subject cards use `card`. Two-column pages, Widgets and full-screen Workspace previews use `split`. Keep the centered `default` forms and the existing Host routes.

## Verification

- [x] On the proposed code, 182 targeted Jest tests passed across RBAC and Notification. All seven PostgreSQL registration tests passed, including a rejected duplicate signup that left the original password, owner and null verification date intact.
- [x] `npm run test:scenario:issue -- singlepagestartup 280` and the same command for #502 passed all five scenarios with simulated email delivery. Checked rollback, recovery after a profile failure and existing account access.
- [x] TypeScript diagnostics and ESLint passed for the 88 TS/TSX files in the initial implementation. `npm run admin-v2:relations:check`, `npx nx run @sps/providers-db:consistency-check`, `node tools/agents/code-placement.mjs`, `bash -n apps/api/create_rbac_subject.sh` and `git diff --check` passed.
- [x] The generated migration ran on the development database. A comparison with the pre-migration snapshot preserved credentials, owners, roles, profiles and order links. Checked the scoped permission and Widget exports.
- [x] Chromium followed sign-in → forgot password → sign-in. Checked reset with and without a test link fragment. Simulated an incorrect registration code and a resend at 375 px and 1,154 px.
- [x] `npm run host:build` passed. Chromium loaded registration, forgot password and reset password on the production build without page errors. Reset correctly prevented submission without a reset code.
- [x] Earlier in implementation, `npm run test:unit:scoped` passed 4,951 tests across 23 projects and `npm run studio:storybook:build` passed. The targeted checks above cover the subsequent changes.
- [x] After the Studio rename, TypeScript, ESLint, manifest validation, the Storybook build and 78 targeted tests passed. Chromium opened all 21 affected stories and exercised registration and sign-in at 375 px. Checked the two-column layout at 1,280 px. Both independent Workspace forms rendered from their page and preview entries.
- [ ] The Studio presentation suite had 370 passes and the same four failures before and after the rename. Design validation still reports missing model directories. The legacy product publisher's `--check` still reports different registration copy. Its one-step preview lacks the email code prompts in the reusable card.
- [ ] The earlier `npm run test:integration:scoped` run had 288 passes, six skips and 96 failures. Of these, 95 also failed with the original code against the same migrated database. All 11 Consistency tests passed in isolation on retry. The intermittent event assertion remains unexplained.
- [ ] The RBAC Nx build has a middleware dependency cycle. RBAC lint, Studio validation and `npm run check:module-dependencies` report existing issues. `node tools/dev/audit-consistency-reads.mjs` reported the same 148 findings as the base after normalizing line numbers.
- [ ] Verify live SES delivery, Google sign-in and linking in both directions, a downstream installation with Startup overrides and a deployment rollback before release.

## Downstream migration

**Registration clients must upgrade with the API.** A request without a code returns HTTP 400. Pause signup and new linking during the switch. Apply `api:db:migrate` and `api:db:seed` with the project's data. Check both POST permissions against the local registration policy. Keep existing verification dates unset until proof is available.

Review custom SDKs, Startup overrides, forms, provisioning scripts and imports of `ADDRESS_VERIFYING_PROVIDERS`. Replace provider-list assumptions with verified ownership. Configure SES and use an existing administrator for unattended setup. Check saved recovery Widget variants before replacing any project-owned renderers.

For custom Studio variants, update the authentication keys in Startup overrides, Storybook links and Figma bindings. Use `card` for the Subject forms and method selector, `split` for Host Pages and RBAC Widgets, and `content-<operation>-split` for Website Builder Widgets. The Workspace forms include the photos and use `split`. The Studio rename requires no database changes.

Check Google identities for missing provider IDs or ambiguous ownership before rollout. Resolve them with the authenticated owner or assisted recovery. Verify that old passwords and linked Google IDs still reach the original profiles, roles and carts. See the [upgrade and rollback instructions](https://github.com/singlepagestartup/singlepagestartup/blob/5857fb950514bc100cd71e381ba5a38e83377a0f/tools/deployer/README.md#upgrading-password-registration).

## Notes

The local checkout also contained unrelated payment and checkout edits. They were excluded from the commits. The checks above used the existing checkout.
