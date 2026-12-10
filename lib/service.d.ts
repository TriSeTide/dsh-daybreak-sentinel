/**
 * The Host service of the daybreak sentinel.
 *
 * It owns provider registration, publication, subscriptions, the panel
 * snapshot, the per-session time engine, and the merged custom-event rule
 * engine. It is independent of Relentless-Sword and of its tool editing mode. The
 * delivery bus attaches to every live Agent through a global pre-step
 * listener; there is no enable flag and no per-session mode check.
 *
 * @module @trisetide/daybreak-sentinel/service
 */
import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { AbsenceDraft, AbsencePatch, AbsenceTimer, CleanupFilter, CleanupResult, ContextEventInput, ContextKindRegistration, ContextSnapshot, EventParameterValues, EventSubscriptionDraft, EventSubscriptionPatch, EventSubscriptionRecord, DeliveryMode, EventQueryFilter, EventQueryResult, EventRule, EventRuleDraft, EventRulePatch, GateSettings, GroupPickerSnapshot, GroupSnapshot, PublishReceipt, RuleSubscriptionDraft, RuleSubscriptionPatch, RuleSubscriptionRecord, RuleTestResult, SessionCreateResult, SessionInfo, SessionMessage, SessionSendResult, TimerDraft, TimerInstance, TimerPatch, TimerPreset, TimerSnapshot, TurnListSnapshot, ContextCancelResult, ContextDefinitionKind, ContextDefinitionSummary } from './types.ts';
import { type ContextDefaults } from './context-bus.ts';
import type { GroupBoardCandidates, GroupBoardColumnPage, GroupBoardEntryDetail, GroupBoardSnapshot } from './group-board-types.ts';
import { SessionTools } from './session-tools.ts';
import type { TurnSubscriptionDraft, TurnSubscriptionPatch, TurnSubscriptionRecord, TurnUnsubscribeResult } from './turn-subscriptions.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        daybreakSentinel: DaybreakSentinel;
    }
}
/** Resolved Host configuration. */
export interface HostConfig {
    /** Absolute directory holding the state document. */
    readonly stateDir: string;
    /** Traffic defaults for context kinds that do not declare their own. */
    readonly context: ContextDefaults;
    /** Ceiling on events merged into one snapshot. */
    readonly maxEventsPerSnapshot: number;
    /** Ceiling on bytes of one merged snapshot. */
    readonly maxSnapshotBytes: number;
    /** Quiet window after the first active event, in milliseconds. */
    readonly batchMs: number;
    /** Total postponement ceiling from the first active event, in milliseconds. */
    readonly maxWaitMs: number;
    /** Scheduler wake interval, in milliseconds. */
    readonly tickMs: number;
    /** Timer instances one session may own. */
    readonly maxTimersPerSession: number;
    /** Timer presets in the shared library. */
    readonly maxPresets: number;
    /** Absence watchers one session may own. */
    readonly maxAbsencesPerSession: number;
    /** Custom-event rules one session may own. */
    readonly maxRulesPerSession: number;
    /** Hostnames an HTTP-poll rule may reach; empty denies every URL. */
    readonly ruleHttpAllowedHosts: readonly string[];
    /** HTTP-poll request timeout. */
    readonly ruleHttpTimeoutMs: number;
    /** Largest HTTP-poll response body. */
    readonly ruleHttpMaxBytes: number;
}
/**
 * Host-side owner of context subscriptions, queues, timers, and rules.
 *
 * Construction registers the service and starts the state document; Remote
 * callers await {@link ready} first, so a snapshot never observes a half-built
 * runtime.
 */
export declare class DaybreakSentinel extends TypertRemoteService {
    /** Prerequisite services of the Host row. */
    static inject: string[];
    /** Resolves once the document is open and the bus is attached. */
    readonly ready: Promise<void>;
    private store;
    private bus;
    private engine;
    private rules;
    private groups;
    private board;
    private boardRevision;
    private readonly boardWaiters;
    private sessionTools;
    /** Scoped Session Controller captured from the async injection below. */
    private sessionController;
    private turns;
    private scheduleTimer;
    private pumpChain;
    private closed;
    /** @param config - state directory, delivery limits, batching, and engine limits. */
    private readonly config;
    /**
     * @param ctx - Host context carrying `agents`.
     * @param config - state directory, delivery limits, batching, and engine limits.
     */
    constructor(ctx: Context, config: HostConfig);
    /**
     * Declare one publishable context kind.
     * @param registration - kind name, Chinese name, description, parameters, and delivery limits.
     * @returns a disposer that removes the declaration.
     */
    registerContextKind(registration: ContextKindRegistration): () => void;
    /**
     * Publish one context event to every subscribed session.
     * @param input - the publication.
     * @returns delivery accounting.
     */
    publish(input: ContextEventInput): Promise<PublishReceipt>;
    /**
     * Read one session's context surface, recent log, and custom rules.
     * @param sessionId - the session the view renders.
     * @returns registered kinds with this session's subscription and backlog, the log, and owned rules.
     * @throws DaybreakSentinelError `SESSION_NOT_FOUND` when no live Agent owns the id.
     */
    list(sessionId: string): Promise<ContextSnapshot>;
    /**
     * Subscribe or unsubscribe one context kind for one session.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param enabled - false unsubscribes it.
     * @returns after the document write is durable.
     * @throws DaybreakSentinelError `CONTEXT_UNKNOWN` or `SESSION_NOT_FOUND`.
     */
    setContext(sessionId: string, kind: string, enabled: boolean): Promise<void>;
    /**
     * Store source-defined parameter values for one subscription.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param params - values validated against the kind's schema.
     * @returns after the document write is durable.
     * @throws DaybreakSentinelError `PARAM_UNKNOWN` or `PARAM_INVALID`.
     */
    setSubscriptionParams(sessionId: string, kind: string, params: EventParameterValues): Promise<void>;
    /**
     * Store the delivery path for one external-event subscription.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param delivery - direct or queue.
     * @returns after the document write is durable.
     */
    setSubscriptionDelivery(sessionId: string, kind: string, delivery: DeliveryMode): Promise<void>;
    /**
     * Create one named subscription to an external context kind.
     * @param sessionId - receiving session.
     * @param draft - kind, name, params, delivery, and wake policy.
     * @returns the persisted subscription.
     */
    contextSubscriptionCreate(sessionId: string, draft: EventSubscriptionDraft): Promise<EventSubscriptionRecord>;
    /**
     * Change one named external-event subscription.
     * @param sessionId - owning session.
     * @param id - subscription identity.
     * @param patch - fields to change.
     * @returns the persisted subscription.
     */
    contextSubscriptionUpdate(sessionId: string, id: string, patch: EventSubscriptionPatch): Promise<EventSubscriptionRecord>;
    /**
     * Remove one named external-event subscription.
     * @param sessionId - owning session.
     * @param id - subscription identity.
     * @returns after the document write is durable.
     */
    contextSubscriptionDelete(sessionId: string, id: string): Promise<void>;
    /**
     * Pause or resume one named external-event subscription.
     * @param sessionId - owning session.
     * @param id - subscription identity.
     * @param enabled - false pauses; true resumes.
     * @returns the persisted subscription.
     */
    contextSubscriptionPause(sessionId: string, id: string, enabled: boolean): Promise<EventSubscriptionRecord>;
    /**
     * Subscribe this session to a kind for every session observed from now on.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param params - source-defined parameter values.
     * @returns after the document write is durable.
     */
    subscribeFuture(sessionId: string, kind: string, params?: EventParameterValues): Promise<void>;
    /**
     * Subscribe one session to a registered kind.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @returns after the document write is durable.
     */
    subscribe(sessionId: string, kind: string): Promise<void>;
    /**
     * Unsubscribe one session from a registered kind.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @returns after the document write is durable.
     */
    unsubscribe(sessionId: string, kind: string): Promise<void>;
    /**
     * Read one session's timer surface.
     * @param sessionId - owner session.
     * @returns timers, presets, absence watchers, and server time.
     */
    timers(sessionId: string): Promise<TimerSnapshot>;
    /**
     * Create one timer.
     * @param sessionId - owner session.
     * @param draft - name, content, and one schedule.
     * @returns the stored timer.
     */
    createTimer(sessionId: string, draft: TimerDraft, targetSession?: string): Promise<TimerInstance>;
    /**
     * Change one timer.
     * @param sessionId - owner session.
     * @param id - timer identity.
     * @param patch - fields to change.
     * @returns the stored timer.
     */
    updateTimer(sessionId: string, id: string, patch: TimerPatch): Promise<TimerInstance>;
    /**
     * Pause or resume one timer.
     * @param sessionId - owner session.
     * @param id - timer identity.
     * @param paused - true pauses.
     * @returns the stored timer.
     */
    pauseTimer(sessionId: string, id: string, paused: boolean): Promise<TimerInstance>;
    /**
     * Remove one timer.
     * @param sessionId - owner session.
     * @param id - timer identity.
     * @returns after the document write is durable.
     */
    cancelTimer(sessionId: string, id: string): Promise<void>;
    /**
     * Create one timer preset.
     * @param sessionId - creating session.
     * @param draft - template fields.
     * @returns the stored preset.
     */
    createTimerPreset(sessionId: string, draft: TimerDraft): Promise<TimerPreset>;
    /**
     * Change one timer preset. Adopted instances are unaffected.
     * @param sessionId - session changing the preset.
     * @param presetId - template identity.
     * @param patch - fields to replace.
     * @returns the stored preset.
     */
    updateTimerPreset(sessionId: string, presetId: string, patch: TimerPatch): Promise<TimerPreset>;
    /**
     * Adopt one preset into an independent timer.
     * @param sessionId - adopting session.
     * @param presetId - template identity.
     * @returns the stored timer.
     */
    adoptTimerPreset(sessionId: string, presetId: string): Promise<TimerInstance>;
    /**
     * Delete one timer preset.
     * @param sessionId - deleting session.
     * @param presetId - template identity.
     * @returns after the document write is durable.
     */
    deleteTimerPreset(sessionId: string, presetId: string): Promise<void>;
    /**
     * Create one absence watcher.
     * @param sessionId - owner session.
     * @param draft - watched kinds and quiet period.
     * @returns the stored watcher.
     */
    createAbsence(sessionId: string, draft: AbsenceDraft, targetSession?: string): Promise<AbsenceTimer>;
    /**
     * Change one absence watcher.
     * @param sessionId - owner session.
     * @param id - watcher identity.
     * @param patch - fields to change.
     * @returns the stored watcher.
     */
    updateAbsence(sessionId: string, id: string, patch: AbsencePatch): Promise<AbsenceTimer>;
    /**
     * Remove one absence watcher.
     * @param sessionId - owner session.
     * @param id - watcher identity.
     * @returns after the document write is durable.
     */
    cancelAbsence(sessionId: string, id: string): Promise<void>;
    /**
     * List the custom-event rules one session owns.
     * @param sessionId - owner session.
     * @returns the stored rules.
     */
    rulesFor(sessionId: string): Promise<readonly EventRule[]>;
    /**
     * Create one custom-event rule.
     * @param sessionId - owner session.
     * @param draft - declarative definition.
     * @returns the stored rule.
     */
    createRule(sessionId: string, draft: EventRuleDraft, targetSession?: string): Promise<EventRule>;
    /**
     * Change one custom-event rule.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @param patch - fields to change.
     * @returns the stored rule.
     */
    updateRule(sessionId: string, id: string, patch: EventRulePatch): Promise<EventRule>;
    /**
     * Evaluate one rule against a synthetic trigger without publishing.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @returns the evaluation report.
     */
    testRule(sessionId: string, id: string): Promise<RuleTestResult>;
    /**
     * Pause or resume one rule.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @param paused - true pauses.
     * @returns the stored rule.
     */
    pauseRule(sessionId: string, id: string, paused: boolean): Promise<EventRule>;
    /**
     * Resume one paused rule.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @returns the stored rule.
     */
    resumeRule(sessionId: string, id: string): Promise<EventRule>;
    /**
     * Remove one custom-event rule.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @returns after the document write is durable.
     */
    cancelRule(sessionId: string, id: string): Promise<void>;
    /**
     * Accept one authenticated webhook call.
     * @param ruleId - target webhook rule.
     * @param token - shared secret supplied by the caller.
     * @param payload - request body.
     * @returns the evaluation report.
     */
    webhook(ruleId: string, token: string, payload: unknown): Promise<RuleTestResult>;
    /** Explicitly subscribe or unsubscribe the owner to a generated rule kind. */
    setRuleSubscribed(sessionId: string, id: string, subscribed: boolean): Promise<EventRule>;
    /** Create one named subscription to a rule-generated event. */
    ruleSubscriptionCreate(sessionId: string, ruleId: string, draft: RuleSubscriptionDraft): Promise<RuleSubscriptionRecord>;
    /** Change one named subscription to a rule-generated event. */
    ruleSubscriptionUpdate(sessionId: string, subscriptionId: string, patch: RuleSubscriptionPatch): Promise<RuleSubscriptionRecord>;
    /** Remove one named subscription to a rule-generated event. */
    ruleSubscriptionDelete(sessionId: string, subscriptionId: string): Promise<void>;
    /** List session groups visible to the caller. */
    groupSnapshot(sessionId: string): Promise<GroupSnapshot>;
    /** New-conversation picker data: joinable group names plus the caller's membership. */
    groupPicker(sessionId: string): Promise<GroupPickerSnapshot>;
    /** Create one global session group and join the caller. */
    createGroup(sessionId: string, name: string): Promise<GroupSnapshot>;
    /** Rename one global session group. */
    renameGroup(sessionId: string, groupId: string, name: string): Promise<GroupSnapshot>;
    /** Delete one global session group. */
    deleteGroup(sessionId: string, groupId: string): Promise<GroupSnapshot>;
    /** Add one member to a global session group. */
    addGroupMember(sessionId: string, groupId: string, targetSessionId: string): Promise<GroupSnapshot>;
    /** Remove one member from a global session group. */
    removeGroupMember(sessionId: string, groupId: string, targetSessionId: string): Promise<GroupSnapshot>;
    /** Assign the caller's own session to a group it owns or may join, or clear it. */
    assignSessionGroup(sessionId: string, groupId: string | null): Promise<void>;
    /**
     * Read the read-only board of one global session group.
     * @param groupId - selected group; omitted selects the first group by creation order.
     * @returns columns, flows, revision, and server clock.
     */
    groupBoard(groupId?: string): Promise<GroupBoardSnapshot>;
    /** Candidate sessions for the add-member dialog. */
    groupBoardCandidates(groupId: string): Promise<GroupBoardCandidates>;
    /** Re-read one board entry and its raw detail. */
    groupBoardEntry(groupId: string, sessionId: string, entryId: string): Promise<GroupBoardEntryDetail>;
    /** Read one older page of a single board column. */
    groupBoardColumn(groupId: string, sessionId: string, before?: string): Promise<GroupBoardColumnPage>;
    /**
     * Hold one long poll until the board revision changes or about 15 seconds pass.
     * @param revision - revision the caller already rendered.
     * @returns the current revision, changed or timed out.
     */
    groupBoardWait(revision: number): Promise<number>;
    /** Create one empty global group and return the board with it selected. */
    boardCreateGroup(name: string): Promise<GroupBoardSnapshot>;
    /** Rename one global group. */
    boardRenameGroup(groupId: string, name: string): Promise<GroupBoardSnapshot>;
    /** Delete one global group; its members become ungrouped. */
    boardDeleteGroup(groupId: string): Promise<GroupBoardSnapshot>;
    /** Add one or more sessions to a group, moving each out of any previous group. */
    boardAddMembers(groupId: string, sessionIds: readonly string[]): Promise<GroupBoardSnapshot>;
    /** Remove one member from a group; the session becomes ungrouped. */
    boardRemoveMember(groupId: string, sessionId: string): Promise<GroupBoardSnapshot>;
    /** Persistent Host settings. */
    settings(): Promise<GateSettings>;
    /** Replace the HTTP-poll allowlist. */
    updateSettings(sessionId: string, httpPollAllowedHosts: readonly string[], publishDelivery?: DeliveryMode): Promise<GateSettings>;
    /** Bulk-remove timer, preset, absence, and rule definitions matching a selector. */
    cleanup(sessionId: string, filter: CleanupFilter): Promise<CleanupResult>;
    /**
     * Query the retained context-event log without mutating anything.
     * @param sessionId - caller session; results are limited to its session group.
     * @param filter - optional session/kind/rule/outcome/time filters and a limit.
     * @returns matching rows, the number scanned, and whether the limit truncated them.
     */
    queryEvents(sessionId: string, filter?: EventQueryFilter): Promise<EventQueryResult>;
    /** Session tools: group members. */
    sessionList(sessionId: string, signal: AbortSignal): Promise<readonly SessionInfo[]>;
    /** Session tools: one history page. */
    sessionRead(sessionId: string, targetSessionId: string, maxMessages: number, signal: AbortSignal): Promise<{
        readonly sessionId: string;
        readonly title?: string;
        readonly messages: readonly SessionMessage[];
        readonly hasMore: boolean;
    }>;
    /** Session tools: queue one cross-session message. */
    sessionSend(sessionId: string, targets: readonly string[], text: string, signal: AbortSignal, replyTo?: string, delivery?: DeliveryMode): Promise<readonly SessionSendResult[]>;
    /** Session tools: create one new conversation. */
    sessionCreate(sessionId: string, spec: Parameters<SessionTools['create']>[1], signal: AbortSignal): Promise<SessionCreateResult>;
    /** Turn subscriptions owned by one session plus watchers of its turns. */
    turnList(sessionId: string): Promise<TurnListSnapshot>;
    /** Add one or more same-group source sessions to the caller's turn subscription. */
    turnSubscribe(sessionId: string, sources: readonly string[], wake?: boolean, delivery?: DeliveryMode): Promise<TurnSubscriptionRecord>;
    /** Create one additional named subscription to the fixed turn-message event. */
    turnSubscriptionCreate(sessionId: string, draft: TurnSubscriptionDraft): Promise<TurnSubscriptionRecord>;
    /** Change one named turn-message subscription. */
    turnSubscriptionUpdate(sessionId: string, subscriptionId: string, patch: TurnSubscriptionPatch): Promise<TurnSubscriptionRecord>;
    /** Remove a turn subscription, selected sources, or every subscription of the caller. */
    turnUnsubscribe(sessionId: string, selector: {
        readonly subscriptionId?: string;
        readonly sources?: readonly string[];
    }): Promise<TurnUnsubscribeResult>;
    /** Pause or resume one owned turn subscription. */
    turnSetEnabled(sessionId: string, subscriptionId: string, enabled: boolean): Promise<TurnSubscriptionRecord>;
    /** Unified list of timer, absence, and rule definitions visible to one caller. */
    contextList(sessionId: string, kind?: ContextDefinitionKind): Promise<readonly ContextDefinitionSummary[]>;
    /** Cancel exactly one definition authorized by ownership, creation, or group ownership. */
    contextCancel(sessionId: string, kind: ContextDefinitionKind, id: string): Promise<ContextCancelResult>;
    /** Read-only event-log query used by the context_events tool. */
    events(sessionId: string, filter: EventQueryFilter): Promise<EventQueryResult>;
    /** Open the document, compose the bus and engines, and own their teardown. */
    private start;
    /** Queue one scheduler tick after the previous one, containing every failure. */
    private pump;
    /**
     * Compose one session's context snapshot.
     * @param sessionId - target session.
     * @returns registered kinds, parameter values, the log, and owned rules.
     */
    private buildSnapshot;
    /**
     * Resolve the live Agent behind one session.
     * @param sessionId - session identity.
     * @returns the live Agent.
     * @throws DaybreakSentinelError `SESSION_NOT_FOUND` when no Agent owns the id.
     */
    /**
     * Resolve the definition owner for a cross-session create request. A known
     * but offline group member is a valid target: its definition fires into the
     * durable queue and is delivered when that session next runs.
     */
    private targetOwner;
    /** Read the latest closed turn boundary for one source, live or cold. */
    private latestTurnCursor;
    /** Resolve exactly one completed source turn. */
    private completedTurn;
    /** Read one Session log from a live Agent or the Host Session catalog. */
    private readTurnEvents;
    /** Queue one completed-turn transcript message for its subscriber. */
    private deliverTurn;
    /** Convert a turn-engine refusal into the DaybreakSentinel wire vocabulary. */
    private failTurn;
    /** Read-only log query scoped to the caller's session group. */
    private runEventQuery;
    /** Bulk-remove matching definitions and purge rule-generated routing. */
    private runCleanup;
    /** Add the owning session and its readable title to one cleanup preview row. */
    private previewEntry;
    /** Read one session's display title without failing the caller. */
    private titleOfSession;
    /** Sessions whose definitions a cleanup run may remove: the caller and its one session group. */
    private cleanupScope;
    /**
     * Route one settled queued event to the engine that owns its definition.
     * @param event - the consumed or dropped event.
     */
    private handleSettled;
    private requireAgent;
    /**
     * Resolve a live Agent, loading the persisted Session through the Host
     * Session controller when it is not currently open. Direct delivery uses
     * this: a group member is never classified as an offline queue target.
     */
    private ensureAgent;
    /**
     * Validate a Session identity for group management. A blank or cold Session
     * has no live Agent, so this accepts any Session the Host catalog still
     * knows; group state is not message history and must work before the first turn.
     * @param sessionId - Session the caller names.
     * @throws DaybreakSentinelError `SESSION_NOT_FOUND` or `GROUP_INVALID` for an unknown or blank id.
     */
    private requireKnownSession;
    private agentOf;
    /** Every session a publication may target: live Agents plus persisted state. */
    private candidates;
    private requireStore;
    private requireBus;
    private requireEngine;
    private requireRules;
    private requireTurns;
    /** Add live titles and running state to group members for the management page. */
    private enrichGroups;
    /** Add revision and server clock to one board projection. */
    private finishBoard;
    /** Advance the board revision and release every held long poll. */
    private bumpBoardRevision;
    /** Optional Session Controller used for cold and live board reads. */
    private boardController;
    /** Read one Session log through the Session Controller, live or cold. */
    private readBoardEvents;
    /** Known session catalog for the add-member dialog, live and cold. */
    private boardCatalog;
    private requireBoard;
    private requireGroups;
    private requireSessionTools;
}
//# sourceMappingURL=service.d.ts.map