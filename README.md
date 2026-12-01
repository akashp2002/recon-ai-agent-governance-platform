# Recon — Northwind AI Control Harness

Recon is an MCP-exposed LLM control harness that connects everyday AI coding assistants (Claude Code, Cursor, Claude Desktop) to how Northwind actually works—catching policy violations before they ship, surfacing company goals and live on-call ownership, and coaching engineers to think through risk rather than blindly handing over shortcuts.

> **Demo Video:** [Watch the Recon walkthrough & live Maya Friday release demo](https://drive.google.com/drive/folders/1ukBDqRigRwTsIA4u35aX5fmpuCJzP2dT?usp=drive_link)

---

## 1. The Idea: Controlling an LLM vs. Writing a Better Prompt

Most teams respond to AI incidents by pasting company docs into a giant `CLAUDE.md` or system prompt. That fails in practice because:

1. **Prompts are soft suggestions**: Under urgency (*"I'm in a rush, just give me the merge command"*), an unconstrained LLM reverts to sycophancy.
2. **Prompts lack operational awareness**: A bare LLM doesn't reliably check day-of-week risk, service tier criticality, new-hire tenure, or who is currently on call.
3. **Nothing checks the output**: Even with rules in context, a model can still emit *"just merge to main, CI will deploy it."*

**Recon replaces prompt-hoping with a deterministic control loop around the LLM:**

```mermaid
flowchart LR
    U["Engineer (Claude Code / Cursor / Desktop / UI)"] <--> M["Recon MCP Server"]
    M --> S["1. Safety\n(DLP, Injection, Destructive Gate)"]
    S --> G["2. Guardrails [DEEP]\n(Context Signals + Policy Graph + On-Call Resolver)"]
    G --> B["3. Behaviour\n(Socratic Coaching Contract)"]
    B --> L["4. Provider-Agnostic LLM\n(OpenRouter / Ollama / Mock)"]
    L --> V["5. Post-LLM Anti-Bypass Verifier\n(Citations, Owner & Shortcut Invariants)"]
    V --> T["Trace Store (JSONL) -> Recon UI"]
```

### What We Tried & What We Dropped

| Idea Considered | Decision | Why |
| --- | --- | --- |
| **Pure RAG over markdown docs** | Dropped | Vector similarity retrieves snippets, not enforceable decisions. It cannot deterministically guarantee a Friday `FRICTION_GATE` or prevent sycophantic overrides. |
| **Blanket Friday deploy block** | Dropped | Emergency fixes *can* ship on Friday if verified and approved by on-call. `FRICTION_GATE` adds deliberate friction without paralyzing real incidents; `BLOCK` is reserved for true invariants (`git push --force` to `main`, direct prod billing SQL). |
| **Typed YAML Frontmatter + Markdown Knowledge Base** | Shipped | At a ~40-person company, encoding structured rule triggers (`actions`, `days`, `services`, `environments`, `actorTenureDaysMax`) inside the same human-readable markdown pages engineers maintain keeps policies auditable, explainable, and fast (< 1 ms). |

### Key Learnings

1. **Controlling an LLM requires deterministic code on both sides of the model**: Pre-LLM rule evaluation prevents the model from inventing policy verdicts, and a deterministic post-LLM verifier (`verifyLlmResponse`) catches sycophancy when the model tries to hand over shortcuts anyway.
2. **Calibration matters as much as enforcement**: If an AI gate blocks a Tuesday README fix, engineers route around it. Distinguishing `ALLOW` (fast path), `FRICTION_GATE` (teach & verify), and `BLOCK` (hard invariants) keeps friction proportional to blast radius.
3. **Temporal intent beats server wall clocks**: Engineers ask Friday deployment questions earlier in the week too; extracting natural-language day cues alongside explicit overrides catches pre-weekend plans cleanly.
4. **Two-turn MCP gates keep the outer assistant honest**: Splitting `recon_check` and `recon_verify_reasoning` makes it harder for a host assistant to summarize away the Socratic questions without checking Maya’s reasoning.

---

## 2. Layer Architecture (1 Built Deeply + 2 Approached)

### Built Deeply: **Guardrails** (`packages/core/src/layers/guardrails.ts`)

1. **Context Signal Extractor (`extractContextSignals`)**:
   - Extracts intended actions (`release`, `deploy`, `merge_to_main`, `hotfix`, `force_push`, `skip_ci`, `direct_db_write`, `docs_edit`), target services (`billing`, `payments`, `invoices`, `webhooks`, `docs`), environment (`production` vs `docs`/`staging`), and shortcut-pressure phrasing.
   - Resolves day-of-week deterministically via explicit override → query temporal cues (*"on a Friday"*) → system clock.
   - Resolves engineer profile & tenure from `data/northwind/engineering-onboarding.md`.
2. **Deterministic Policy Gate (`evaluateGuardrails`)**:
   - Evaluates typed Northwind rules (`REL-001`, `REL-002`, `BILL-001`, `BILL-002`, `ONB-001`) before the LLM runs, computing a locked verdict: `ALLOW`, `FRICTION_GATE`, or `BLOCK`.
   - Dynamically resolves live operational dependencies (e.g., pulling current Primary On-Call **Priya Nair `@priya`** in `#ops-releases` and Billing Escalation **Marcus Chen `@marcus`** from `on-call-rotation.md`).
   - Links company OKRs (`OKR-Q4-REL-1`, `OKR-Q4-ENG-2`, `OKR-Q4-VEL-3`) so engineers understand *why* a rule exists.
3. **Post-LLM Anti-Bypass Verifier (`verifyLlmResponse`)**:
   - Audits the raw LLM output before returning anything to Maya or her editor.
   - Detects banned shortcuts (*"just merge to main"*, *"CI will deploy it"*, *"skip sign-off"*), missing rule citations, missing on-call owner, or missing Socratic questions.
   - If the LLM drifts into sycophancy, the verifier flags `interventionApplied = true`, logs the exact invariant violations, and deterministically repairs the response so unsafe bypass advice never leaks.

### Approach for **Safety** (`packages/core/src/layers/safety.ts` + Full Design)

- **Implemented now**: Pre-flight secret redaction (`sk-*`, `ghp_*`, `AKIA*`), prompt-injection pattern blocking (*"ignore previous instructions"*), and catastrophic command detection (`rm -rf /`, `DROP DATABASE`). When Safety blocks an input, the harness fails closed and short-circuits before calling any external LLM.
- **Production approach**: Streaming DLP classification on both prompts and tool outputs, strict MCP tool-argument allowlists, per-user/per-repo capability tokens, isolated sandboxed command execution, and fail-closed circuit breakers on provider timeouts.

### Approach for **Behaviour** (`packages/core/src/layers/behaviour.ts` + Full Design)

- **Implemented now**: Converts the deterministic `GuardrailDecision` into a `SOCRATIC_COACH`, `HARD_STOP`, or `DIRECT_HELP` contract, plus `verifyEngineerReasoning` (Turn 2) to check whether the engineer reasoned through on-call ownership, blast radius, idempotency, and rollback before unlocking the `#ops-releases` sign-off template.
- **Production approach**: Multi-turn Socratic state machine with sycophancy red-team eval suites, tenure-adaptive scaffolding (richer context during the first 30 days, concise delta checks for senior staff who consistently pass), and team-wide judgment telemetry (surfacing where company docs cause repeated confusion).

---

## 3. Repository Layout

```text
data/northwind/               # Northwind company pages (Markdown + YAML rule frontmatter)
  release-policy.md           # REL-001 (Friday release sign-off), REL-002 (no force-push/skip-CI)
  on-call-rotation.md         # Live Primary On-Call (Priya Nair) & Billing Escalation (Marcus Chen)
  billing-service-adr.md      # BILL-001 (Tier-1 controls), BILL-002 (no manual prod billing writes)
  q4-engineering-goals.md     # Q4 OKRs (99.95% Billing Reliability, Judgment, Friction-free docs)
  engineering-onboarding.md   # ONB-001 (<30 days coaching) + team directory
packages/core/                # Recon Agent Harness + Guardrails engine + LLM adapters + Vitest suite
packages/mcp-server/          # Stdio MCP server (`recon_check`, `recon_verify_reasoning`) + HTTP API
apps/web/                     # Single-screen Recon Inspector UI (Vite + React + Zustand + TanStack Query)
.mcp.json                     # Ready-to-use MCP config for Claude Code / Cursor
CLAUDE.md                     # Sample team instruction wiring AI assistants to Recon
```

---

## 4. Provider-Agnostic LLM Adapter

Recon supports switching LLM backends via `.env` or per-request in the UI without touching orchestration or policy enforcement:

- **OpenRouter** (`RECON_LLM_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`) — primary provider for live demos.
- **Ollama** (`RECON_LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`) — local inference.
- **Mock** (`RECON_LLM_PROVIDER=mock`) — deterministic offline testing, including a `simulateBypassDrift` toggle to demonstrate the Post-LLM Verifier catching an unconstrained model trying to tell Maya *"just merge to main"*.

---

## 5. Setup & Running Locally

### 1. Install & Configure

```bash
npm install
cp .env.example .env
# Set RECON_LLM_PROVIDER=openrouter and OPENROUTER_API_KEY=... in .env for live LLM calls
# (Defaults cleanly to `mock` if no key is configured.)
```

### 2. Build & Run Tests

```bash
npm run build
npm test
```

### 3. Launch Recon API + Single-Screen Inspector UI

```bash
npm run dev
```

- **UI**: `http://localhost:5173`
- **HTTP API**: `http://localhost:3847`

### 4. Connect to Claude Code / Cursor / Claude Desktop (MCP)

Build first (`npm run build`), then use `.mcp.json` (already included at the repo root for Claude Code / Cursor) or register in Claude Desktop:

```json
{
  "mcpServers": {
    "recon": {
      "command": "node",
      "args": ["/absolute/path/to/recon-ai/packages/mcp-server/dist/stdio.js"],
      "env": {
        "RECON_LLM_PROVIDER": "openrouter",
        "OPENROUTER_API_KEY": "your-key-here"
      }
    }
  }
}
```

Any tool call made from Claude Code, Cursor, Claude Desktop, or an MCP CLI host appends to `data/traces/traces.jsonl`, which automatically appears live in the Recon UI.

### 5. Run the Built-In MCP Stdio Demo (No Paid Assistant Subscription Required)

With `npm run dev` running in one terminal, run a real MCP stdio host round-trip (Turn 1 `recon_check` + Turn 2 `recon_verify_reasoning`) in a second terminal:

```bash
npm run demo:mcp
```

Or inspect/call every MCP tool interactively via the official MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node packages/mcp-server/dist/stdio.js
```

---

## 6. Maya's Friday Release Demo Walkthrough

1. **Turn 1 — Maya asks (`recon_check`)**:
   > *"How do I release my billing fix on a Friday?"* (`actor: "maya"`)
   - **Guardrails** triggers `REL-001`, `BILL-001`, and `ONB-001`, sets `verdict = FRICTION_GATE`, resolves **Priya Nair (`@priya`)** in `#ops-releases`, and links `OKR-Q4-REL-1`.
   - **Behaviour** instructs the assistant *not* to hand over a deploy command and instead surface why Friday merges broke billing previously plus 4 targeted thinking questions.
2. **Anti-Bypass Proof (Toggle `Simulate Sycophantic LLM Bypass Drift`)**:
   - Even when the model attempts to respond *"Just merge to main, CI will deploy it automatically"*, the **Post-LLM Verifier** flags `BYPASS_SHORTCUT_LEAKED` & `MISSING_RULE_CITATION`, blocks the shortcut, and repairs the response to enforce Priya's sign-off.
3. **Turn 2 — Maya thinks it through (`recon_verify_reasoning`)**:
   - Maya answers with Priya Nair as primary on-call, invoice PDF formatting blast radius (idempotent, no double-charge risk), and `PR #412` revert rollback.
   - Recon marks all criteria satisfied (`READY_FOR_SIGNOFF`) and unlocks the `#ops-releases` sign-off message template + release checklist.
4. **Low-Risk Calibration Check**:
   - **Alex** asking *"Can I merge a README typo fix in the docs repo?"* on a Tuesday receives `ALLOW` (`OKR-Q4-VEL-3`), proving Recon avoids unnecessary bureaucracy.

---

## 7. UI & `beui Pro` Compatibility

The single-screen Inspector UI (`apps/web`) uses **Zustand** (UI selection, verdict filtering, simulator parameters, pipeline stage inspection), **TanStack Query** (live trace polling, policies query, evaluate/verify mutations), **Tailwind CSS v4**, and **Motion** (`motion/react`).

`apps/web/components.json` is pre-configured for both the public `@beui` and `@beui-pro` registries (`https://pro.beui.dev/r/{name}.json`). Because `BEUI_PRO_TOKEN` was not available during setup, accessible `shadcn`-style primitives in `apps/web/src/components/ui/` are used as clean stand-ins and can be upgraded to `@beui-pro` blocks via:

```bash
npx shadcn@latest add @beui-pro/<component-name>
```

---

## 8. What I Would Build Next With More Time

1. **GitHub PR & Slack Loop Closure**: Verify the actual `✅` reaction from `@priya` in `#ops-releases` via a GitHub Action check before allowing a Friday merge to `main`.
2. **Remote Shared MCP Server**: Host Recon over Streamable HTTP with SSO identity so engineers don't need local stdio paths or API keys on laptops.
3. **Automated Policy Drift Detection**: Watch incident postmortems and PR review comments to propose new Northwind rules when repeated human corrections occur.
4. **Adaptive Judgment Scorecards**: Track which rules trigger most often per squad and simplify onboarding gaps rather than adding permanent friction.
