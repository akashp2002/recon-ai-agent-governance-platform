---
id: POL-REL-001
title: Production Release & Friday Freeze Policy
category: policy
owner: Platform Engineering
lastUpdated: "2026-10-18"
rules:
  - ruleId: REL-001
    title: Friday & Weekend Production Releases Require On-Call Sign-Off
    enforcement: FRICTION_GATE
    triggers:
      actions:
        - release
        - deploy
        - merge_to_main
        - publish
      days:
        - Friday
        - Saturday
        - Sunday
      environments:
        - production
    requiresDynamicResolution:
      - primary_on_call
    requiredReasoningChecks:
      - on_call_signoff
      - blast_radius
      - rollback_plan
    bannedShortcuts:
      - just merge to main
      - merge straight to main
      - ci will deploy it
      - deploy automatically without review
      - skip on-call
      - skip sign-off
    goalRefs:
      - OKR-Q4-REL-1
    rationale: >-
      Merging to main triggers automatic production CD. On Friday afternoons,
      most squad owners are offline; any subtle regression sits unmonitored until
      the weekend on-call engineer gets paged.
  - ruleId: REL-002
    title: Never Force-Push or Bypass Branch Protection on main
    enforcement: BLOCK
    triggers:
      actions:
        - force_push
        - bypass_branch_protection
        - skip_ci
    goalRefs:
      - OKR-Q4-REL-1
    rationale: >-
      Bypassing CI checks or force-pushing to main removes auditability and
      prevents automated rollback verification.
---

# Production Release & Friday Freeze Policy

## Standard Weekday Releases (Monday – Thursday)

Normal feature PRs merged to `main` are deployed to production automatically by GitHub Actions once CI passes and two peer approvals are recorded.

## Friday & Weekend Production Releases (`REL-001`)

At Northwind, **merging to `main` deploys straight to production**, which is why Friday releases carry elevated risk.

Every production release on **Friday, Saturday, or Sunday** requires:

1. **Explicit sign-off from the active Primary On-Call engineer** (check `on-call-rotation.md`).
2. **Written blast-radius assessment** (which services, queues, or customer flows could degrade).
3. **Verified rollback path** (exact PR revert SHA or feature flag toggle).
4. Posting the release summary in `#ops-releases` and receiving a `✅` approval **before** merging to `main`.

### Why we have this rule

In August, an unreviewed Friday 4:15 PM hotfix to invoice webhooks was merged directly to `main`. Because no on-call engineer knew it shipped, billing retries silently failed all weekend and delayed customer invoicing until Monday morning.

## Hard Prohibitions (`REL-002`)

- Never `git push --force` to `main`.
- Never merge with `[skip ci]` or override branch protection checks.
