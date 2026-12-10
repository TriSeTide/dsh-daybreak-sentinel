# @elysium/daybreak-sentinel · Daybreak Sentinel

> **ElyH context-event platform**: one ingress for external and internal events, with per-session subscriptions, queues and merged injection, plus timer and event-rule engines.
>
> **Suite note**: This plugin is part of the [Elysium-Harness](https://github.com/TriSeTide/Elysium-Harness) (ElyH) suite. It works best in the parent repository [TriSeTide/Elysium-Harness](https://github.com/TriSeTide/Elysium-Harness) together with the full set of ElyH plugins.

## Overview

Daybreak Sentinel is the ElyH context-event platform. It solves how external/internal events reach the model context reliably and per session:

- **Unified event ingress**: source plugins (e.g. Hoarding-Calico, Ayla-Channel) register event kinds and publish trigger events; this plugin owns subscription, dedupe, TTL and backpressure.
- **Per-session isolation and merged injection**: every session has its own subscriptions, queue and injection log; multiple events are merged into one snapshot only while the target is idle, never interrupting a running turn.
- **Time engine**: once/delay/RRULE/secondly/timezone timers, timer presets and absence reminders, with its own scheduler; it does not use native DSH Schedule.
- **Event rule engine**: declarative composition (all/any/not/sequence) over internal DSH events, time, absence, HTTP poll and webhook; generates subscribable agent.script.<ruleId> events and runs isolated scripts.
- **Session groups and board**: a global collection of session groups (a session belongs to at most one group); the ElyH sidebar hosts a read-only group board, and cross-session tools are limited to the current session group.

## Requirements

- **DSH**: >= 0.2.2-rc.5 < 0.3.0 (all peerDependencies pin this release line; exact 0.2.2-rc.5 is used)
- **Node.js**: >= 24.9.0
- **Browser half**: requires the connection, locale and UI services declared in dsh.client (provided by the DSH Web shell)

## Install

Install through a DSH profile (replace <profile> with your target profile, e.g. default / web):

**1) From npm (after publish)**

    dsh plugin --profile <profile> add @elysium/daybreak-sentinel@0.1.0

**2) From GitHub**

    dsh plugin --profile <profile> add github:TriSeTide/dsh-daybreak-sentinel

**3) Local development (link to a decoupled package directory, absolute path)**

    dsh plugin --profile <profile> add link:/absolute/path/to/dsh-daybreak-sentinel

The package contributes one bundle row from cordis.patch.yml. Remove the dependency and the bundle row together when uninstalling.

## Configuration

The bundle row and its key config (actual cordis.patch.yml):

    - insert:
        - id: elysia-daybreak-sentinel
          name: '@elysium/daybreak-sentinel'
          config:
            stateDir: !!js dshHomePath('daybreak-sentinel')

Key fields (all optional except stateDir; defaults in parentheses):

| Field | Meaning |
|---|---|
| stateDir | Required. Absolute directory of the state document; defaults to dshHomePath('daybreak-sentinel') |
| contextTtlMs | Default TTL of an undelivered event (900000) |
| contextMaxBytes | Per-event size limit in bytes (65536) |
| contextQueueDepth | Undelivered events retained per session (64) |
| snapshotMaxEvents / snapshotMaxBytes | Max events / bytes merged into one snapshot (16 / 8192) |
| batchMs / maxWaitMs | Quiet window after the first active event / total postponement cap, ms (1200 / 5000) |
| tickMs | Scheduler wake interval for timers, absence and time rules (250) |
| maxTimersPerSession / maxPresets | Timers per session / shared timer presets (64 / 64) |
| maxAbsencesPerSession / maxRulesPerSession | Absence watchers / event rules per session (32 / 64) |
| ruleHttpAllowedHosts | Hostnames an HTTP-poll rule may reach; empty denies every URL ([]) |
| ruleHttpTimeoutMs / ruleHttpMaxBytes | HTTP-poll timeout / response limit (10000 / 65536) |

## Usage

**UI entry (Web shell)**

- **ElyH sidebar "Session groups"** (order 31): opens the host-level session-group board with group selection, create/rename/delete, add/remove members, and a per-member read-only activity stream.
- **Conversation view tabs** (shown only while the session is in a group): Events (order 22), Timers (23), Log (24), right after Tools/Presets.
- **Conversation header**: group tracker; **new-conversation hero**: group picker.

**Main pages**

- **Events**: event-kind subscriptions and parameters, plus event rules (including HTTP poll and webhook setup).
- **Timers**: timers, timer presets, absence reminders.
- **Log**: published / queued / delivered / consumed / failed / dropped injection log.

**Model tools (9)**

- timer_create — create a timer
- absence_create — create an absence reminder
- event_rule_create — create an event rule
- event_rule_test — test an event rule
- session_create — create a session
- session_list — list session-group members
- session_send — send a session message
- context_list — list definitions
- context_cancel — cancel one definition

**Event layers**

- Layer 1: source plugins register kinds and publish trigger events; multi-session subscriptions.
- Layer 2: this plugin's custom rules/scripts generate agent.script.<ruleId> events.
- Layer 3: this plugin's per-session time events (timer/preset/absence); not subscribable.

**Typical steps**

1. **Create a group**: sidebar "Session groups" → create (name only) → add members (search + multi-select; sessions already in another group move over).
2. **Subscribe to events**: open a session's Events tab, pick a kind and parameters (e.g. source sessions, all-current/all-future), set TTL as needed.
3. **Create a timer**: Timers tab or timer_create with once/delay/RRULE/secondly/timezone; presets can be adopted by other sessions as independent instances.
4. **Create a rule**: Events tab → event_rule_create over internal events/time/absence/HTTP poll/webhook (all/any/not/sequence); try it with event_rule_test.
5. **Check the log**: the Log tab shows published/queued/delivered/consumed/failed/dropped.
6. **Cross-session**: within one session group use session_list / session_send / session_create; session_create can pick preset/workspace/title.

## Data and permissions

- **State file**: <stateDir>/daybreak-sentinel-state.json, holding subscriptions, queues, event log, timers/presets/absence/rules and groups; writes use a temp file + rename for atomic replacement.
- **Secrets**: a webhook rule stores only the SHA-256 hash of its secret (webhookTokenHash); the plaintext is never persisted, and HTTP-poll URLs may not embed credentials.
- **Network and approvals**: HTTP polls are denied by default (an empty ruleHttpAllowedHosts denies every URL; redirects are refused and responses are size-bounded); webhook is an authenticated daybreakSentinel/webhook Remote method, not a public HTTP route.
- **Script boundary**: event scripts run in a worker thread with a heap ceiling and a wall-clock budget; Node vm is a language sandbox, not a security boundary.
- **Session boundary**: board APIs take no caller session id and are a host-level read-only projection; cross-session events and session_send/session_create are limited to the current session group; the plugin keeps no session ownership or management role.
- **Tools and sessions**: model tools must be called inside a session; there is no global enable switch and no health panel.

## Development

    pnpm install
    pnpm run typecheck
    pnpm test        # 233 tests across 21 spec files
    pnpm run build   # tsc, emits lib (Host half)
    pnpm run bundle  # tsdown, emits lib/client.js (browser half)

Development requires Node >= 24.9.0.

## 中文

中文版见 [README.md](./README.md)
