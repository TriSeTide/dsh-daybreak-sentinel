# daybreak-sentinel · Daybreak Sentinel

> **A context-event platform plugin for DSH**: one ingress for external and internal events with per-session subscriptions, queues and merged injection, plus a built-in time engine, event-rule engine, and session groups with a board.

## What this plugin is

Daybreak Sentinel is a standalone plugin you install into any DSH profile. It delivers external or internal events reliably into the model context and adds scheduling and session-group management: events are isolated per session, and each session owns its subscriptions, queue and injection log. Multiple events are merged into one snapshot only while the session is idle, so a running turn is never interrupted. It ships its own timer and absence scheduler, event-rule engine, session-group board and 9 model tools. Once installed into a profile, the DSH Web shell shows the corresponding UI with no extra frontend project.

## Use cases

For users and integrators who need event-driven context in DSH:

1. **Cross-session event distribution**: upstream modules publish messages, alerts or task events; sessions subscribe and fold them into the model context without per-event injection bloating the context.
2. **Timers and absence reminders**: one-shot, delayed, recurring (RRULE), per-second or timezone-aware schedules, and wake-up after a quiet period, without relying on OS cron or an external scheduler.
3. **Conditional automation**: generate subscribable events when tool calls, turn start/end, job registration, subagent start/end, time, HTTP poll or webhook meet combined conditions.
4. **Multi-session collaboration and inspection**: organize sessions into groups and review a cross-session activity stream with membership management on a host-level board.
5. **Single-package integration**: the host half and browser half ship in one package and install as one npm dependency into any DSH profile.

## Advantages

Compared with hand-written polling, a custom scheduler or a custom frontend, this plugin provides:

1. **Merged injection instead of per-event injection**: up to 16 events / 8 KB are merged into one snapshot per idle window (configurable), reducing context usage and turn interruptions.
2. **Durable, recoverable and bounded**: subscriptions, queues, timers and rules are written to a JSON state document (temp file + rename, atomic); default TTL 15 minutes, 64 queued events per session, dedupe and backpressure built in.
3. **Complete time semantics**: one-shot/delayed/RRULE/per-second/timezone plus absence scheduling, independent of native DSH Schedule; each timer persists its own anchorAt so recurring firings do not drift.
4. **Declarative rules with isolated scripts**: all/any/not/sequence combine multiple triggers; scripts run in a worker thread with a heap ceiling and wall-clock budget, and one failing rule does not affect the plugin or other rules.
5. **UI and tools in one package**: 3 conversation views, the session-group board and 9 model tools ship with the package and work out of the box, with no extra frontend project.

## Features

### Context events

- **Event-kind registration**: callers register a kind through the public interface (required Chinese name nameZh, description, traffic limits, subscription parameter schema) and publish events.
- **Per-session subscriptions**: subscription state and parameters are isolated per session; parameters support multi-select of sessions/sources, all-current sessions, all-future sessions, and more.
- **Durable queues**: undelivered events are kept per session with TTL, dedupe, a per-session depth limit and backpressure.
- **Merged injection**: while the target is idle, multiple events are merged into one snapshot; a running turn is never interrupted.
- **Injection log**: records published / queued / delivered / consumed / failed / dropped.
- **Event-rule engine**: declarative composition over internal events (session/event, tool/call, tool/result, turn/start, turn/end, job/registered, job/settled, subagent/start, subagent/end) plus time, absence, HTTP poll and webhook, generating subscribable agent.script.<ruleId> events; scripts run isolated.

### Time engine

- **Timers**: one-shot (once), delayed (after), RRULE, per-second (everySeconds), timezone-aware; a session may own many, and a firing enters only its owner session.
- **Timer presets**: shared templates; another session adopting a preset gets an independent instance, and editing the preset does not change already adopted timers.
- **Absence reminders**: watch the global lastSeenByKind and wake after a quiet period; no subscription required.
- **Reliability**: each timer persists its own anchorAt so a bare RRULE does not drift; RRULE has a one-minute minimum; maxFires + autoDelete retires a definition only after its final event is consumed.

### Session groups and board

- **Global group collection**: a session belongs to at most one group; create, rename and delete groups and add/remove members (a session already in another group moves over).
- **Host-level read-only board**: one column per member, the latest 100 entries per column with load-older paging; cross-column curves show data flow; a right-side drawer shows one entry's detail. When a connected entry scrolls out of its column, a short arrow marks the direction; clicking it scrolls all linked entries back into view in their columns.
- **Entry points**: the DSH Web sidebar "Session groups", the conversation-header group tracker, and the new-conversation group picker.
- **Cross-session capabilities**: within one group use session_list / session_send / session_create; board Remote APIs take no caller session id.

## Requirements

- **DSH**: ^0.3.0-rc.3 (all peerDependencies pin this release line; exact 0.3.0-rc.3 is used)
- **Node.js**: ^24.22.3 || >=26.13.1
- **Browser half**: requires the connection, locale and UI services provided by the DSH Web shell (declared in dsh.client)

## Installation

Install through a DSH profile (replace <profile> with your target profile, e.g. default / web):

**1) From npm (after publish)**

    dsh plugin --profile <profile> add @trisetide/daybreak-sentinel@0.1.3

**2) From GitHub**

    dsh plugin --profile <profile> add github:TriSeTide/dsh-daybreak-sentinel

**3) Local development (link to a decoupled package directory, absolute path)**

    dsh plugin --profile <profile> add link:/absolute/path/to/dsh-daybreak-sentinel

The package contributes one bundle row from cordis.patch.yml. Remove the dependency and the bundle row together when uninstalling.

## Configuration

The bundle row and its key config (actual cordis.patch.yml):

    - insert:
        - id: elysia-daybreak-sentinel
          name: '@trisetide/daybreak-sentinel'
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

**UI entry (DSH Web shell)**

- **DSH Web sidebar "Session groups"** (order 31): opens the host-level session-group board with group selection, create/rename/delete, add/remove members, and a per-member read-only activity stream.
- **Conversation view tabs** (shown only while the session is in a group): Events (order 22), Timers (23), Log (24).
- **Conversation header**: group tracker; **new-conversation page**: group picker.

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

- Layer 1: upstream modules register event kinds and publish trigger events; multi-session subscriptions.
- Layer 2: this plugin's event rules generate agent.script.<ruleId> events.
- Layer 3: this plugin's per-session time events (timer/preset/absence); not subscribable.

**Typical steps**

1. **Create a group**: sidebar "Session groups" → create (name only) → add members (search + multi-select; sessions already in another group move over).
2. **Subscribe to events**: open a session's Events tab, pick a kind and parameters (e.g. source sessions, all-current/all-future), set TTL as needed.
3. **Create a timer**: Timers tab or timer_create with once/delay/RRULE/per-second/timezone; presets can be adopted by other sessions as independent instances.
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

Development requires Node ^24.22.3 || >=26.13.1.

## 中文

[中文 README →](./README.md)

## License

MIT
