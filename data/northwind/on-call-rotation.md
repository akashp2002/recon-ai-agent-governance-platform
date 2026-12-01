---
id: OPS-ONCALL-001
title: Engineering On-Call Rotation & Escalation
category: operations
owner: Engineering Operations
lastUpdated: "2026-11-30"
dynamicData:
  currentWeek: "2026-11-30 to 2026-12-06"
  primaryOnCall:
    name: Priya Nair
    role: Senior Platform Engineer
    slack: "@priya"
    channel: "#ops-releases"
  billingEscalation:
    name: Marcus Chen
    role: Staff Payments Engineer
    slack: "@marcus"
  signoffProtocol: >-
    Post PR link, blast radius summary, monitoring dashboard link, and rollback
    commit/flag in #ops-releases and wait for ✅ from Primary On-Call.
---

# Engineering On-Call Rotation & Escalation

## Current Week (`2026-11-30` to `2026-12-06`)

| Role | Engineer | Slack Handle | Scope |
| --- | --- | --- | --- |
| Primary On-Call | **Priya Nair** | `@priya` | Production release sign-offs & incident response |
| Billing Escalation | **Marcus Chen** | `@marcus` | Tier-1 payment pipelines, webhooks, ledger state |

## How to Request Friday Release Sign-Off

Post the following template in `#ops-releases` and tag the active Primary On-Call:

- **PR / Change:** `<link>`
- **Service & Blast Radius:** `<what fails if this breaks>`
- **Monitoring:** `<Datadog / Sentry link to watch for 15m post-deploy>`
- **Rollback Path:** `<git revert SHA or feature flag>`
