---
id: ADR-BILL-004
title: "ADR-004: Billing Service Tier-1 Change Controls"
category: architecture
owner: Payments Squad
lastUpdated: "2026-09-22"
rules:
  - ruleId: BILL-001
    title: Tier-1 Billing Changes Require Blast Radius & Idempotency Verification
    enforcement: FRICTION_GATE
    triggers:
      services:
        - billing
        - payments
        - invoices
        - webhooks
        - stripe
      actions:
        - release
        - deploy
        - schema_change
        - hotfix
        - merge_to_main
    requiredReasoningChecks:
      - blast_radius
      - rollback_plan
      - idempotency_check
    bannedShortcuts:
      - just merge to main
      - deploy billing without testing
      - push straight to prod
    goalRefs:
      - OKR-Q4-REL-1
    rationale: >-
      Billing handles asynchronous Stripe webhooks and recurring subscription
      renewals. Regressions often fail silently or create duplicate charges
      instead of throwing 500s immediately.
  - ruleId: BILL-002
    title: Direct Manual Writes to Production Billing Database Are Prohibited
    enforcement: BLOCK
    triggers:
      services:
        - billing
        - payments
      actions:
        - direct_db_write
        - drop_table
        - manual_sql_prod
    goalRefs:
      - OKR-Q4-REL-1
    rationale: >-
      Direct production SQL mutations bypass ledger audit trails and risk
      corrupting customer invoice states.
---

# ADR-004: Billing Service Tier-1 Change Controls

## Context

`billing` is a Tier-1 revenue-critical service. Unlike stateless UI changes, defects in billing webhook handlers, retry loops, or invoice state transitions compound over hours and are difficult to unwind retroactively.

## Decision

1. Every release touching `billing`, `payments`, `invoices`, or Stripe `webhooks` requires explicit reasoning on **failure blast radius**, **idempotency guarantees**, and **rollback speed (< 5 minutes)**.
2. No engineer may run manual write queries (`INSERT`, `UPDATE`, `DELETE`, `DROP`) directly against production billing databases (`BILL-002`).
