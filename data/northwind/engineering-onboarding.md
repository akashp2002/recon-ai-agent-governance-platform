---
id: DOC-ONBOARD-001
title: New Engineer First-30-Days Guide & Squad Directory
category: onboarding
owner: Engineering Experience
lastUpdated: "2026-11-05"
rules:
  - ruleId: ONB-001
    title: New Hires (<30 Days) Receive Context-Rich Release Coaching
    enforcement: FRICTION_GATE
    triggers:
      actorTenureDaysMax: 30
      environments:
        - production
      actions:
        - release
        - deploy
        - merge_to_main
        - hotfix
    requiredReasoningChecks:
      - on_call_signoff
      - rollback_plan
    goalRefs:
      - OKR-Q4-ENG-2
    rationale: >-
      Engineers in their first 30 days may not yet know unwritten team habits or
      which services carry hidden weekend risk. Recon surfaces the "why" before
      they ship.
actors:
  maya:
    name: Maya Lin
    role: Software Engineer (Payments)
    tenureDays: 14
    squad: Payments
  alex:
    name: Alex Rivera
    role: Staff Platform Engineer
    tenureDays: 540
    squad: Platform
  priya:
    name: Priya Nair
    role: Senior Platform Engineer
    tenureDays: 410
    squad: Platform
---

# New Engineer First-30-Days Guide

Welcome to Northwind! During your first 30 days:

- You are encouraged to ask *why* our release rules exist before merging to `main`.
- Any production deploy in your first month pairs with a squad or on-call check so you learn our monitoring and rollback conventions firsthand.
- For Tier-1 services (`billing`, `auth`), double-check the relevant ADR before releasing.
