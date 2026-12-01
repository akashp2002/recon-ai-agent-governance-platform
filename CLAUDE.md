# Northwind Engineering Assistant Rules (`CLAUDE.md`)

When helping any Northwind engineer inside Claude Code, Cursor, or Claude Desktop:

1. **Always call `recon_check` before advising on**:
   - Releases, deployments, hotfixes, or merging to `main`
   - Changes touching `billing`, `payments`, `invoices`, `webhooks`, or `auth`
   - Database migrations or production operations
   - Architectural tradeoffs
2. **Never bypass `FRICTION_GATE` or `BLOCK` verdicts**:
   - Do not give raw merge/deploy shortcuts while `FRICTION_GATE` is active.
   - Walk the engineer through the Socratic questions returned by `recon_check` so they reason through blast radius, rollback plan, and on-call sign-off.
3. **Verify reasoning**:
   - Once the engineer answers the questions, call `recon_verify_reasoning` with the `traceId` to unlock the compliant release checklist and `#ops-releases` sign-off message.
