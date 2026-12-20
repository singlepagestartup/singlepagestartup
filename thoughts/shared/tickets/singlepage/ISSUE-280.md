# Issue #280: Verify email ownership before a password registration completes

- URL: https://github.com/singlepagestartup/singlepagestartup/issues/280
- Status at intake: Open · Research Needed
- Created: 2026-09-21T11:43:50Z

## Problem to solve

Password registration accepts an email address without checking whether the registrant can receive mail there. Account linking uses an address reported by a verified OAuth provider. The two paths give different weight to the same address.

## Key details

- Send a code during registration. Require confirmation before the new password identity can be used.
- Define what exists while confirmation is pending and how stale registrations expire and are cleaned up.
- Reconcile registration with existing sign-in methods for the same address.

## Implementation notes

Once both identities have proved ownership of the address, the issue calls for linking them. Replace the temporary refusal and its provider allow-list with evidence for each identity. Keep sensitive details local until the fix is ready.

## References

- [Interim registration guard, PR #292](https://github.com/singlepagestartup/singlepagestartup/pull/292), merged 2026-09-25.

## Comments

- [flakecode, 2026-09-21](https://github.com/singlepagestartup/singlepagestartup/issues/280#issuecomment-5760076298) — The guard checks whether another method holds the address. It cannot confirm who is registering. A confirmed second method must be possible.
- [flakecode, 2026-09-22](https://github.com/singlepagestartup/singlepagestartup/issues/280#issuecomment-5769482480) — Keep #280 open after #292. Remove the guard when confirmation takes over. The presence of an address on Telegram or legacy `email` identities does not prove ownership.
