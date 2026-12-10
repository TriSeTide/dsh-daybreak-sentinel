/**
 * The state document of the daybreak sentinel: subscriptions, parameter values,
 * queues, the event log, timers, absence watchers, and custom-event rules.
 * It is separate from any other plugin's state and never reads another
 * plugin's document.
 *
 * Every mutation rewrites the whole document through a temporary file and one
 * rename, so a reader never observes a partial write. Mutations are serialized
 * because publications, step injections, and timer ticks can interleave on the
 * event loop.
 *
 * Version 1 documents (subscriptions, queues, log only) are migrated on read.
 * Unknown document fields are ignored on read: a document written by a later
 * build that adds fields remains readable.
 *
 * @module @trisetide/daybreak-sentinel/state
 */
import type { AbsenceTimer, DeliveryMode, EventLogEntry, EventRule, EventParameterValues, EventSubscriptionRecord, FutureSubscription, GateDocument, GateSettings, QueueRecord, RuleSubscriptionRecord, SessionGroup, SessionRecord, TimerInstance, TimerPreset } from './types.ts';
import type { TurnSubscriptionRecord } from './turn-subscriptions.ts';
/** File name of the gate document inside the configured state directory. */
export declare const DOCUMENT_FILE_NAME = "daybreak-sentinel-state.json";
/** Document generation this build writes. */
export declare const DOCUMENT_VERSION = 2;
/** Retained event-log rows per session. */
export declare const EVENT_LOG_LIMIT = 50;
/** Retained consumed ids and dedupe keys per session. */
export declare const QUEUE_HISTORY_LIMIT = 64;
/** One session's resolved subscription state. */
export interface ResolvedSubscription {
    /** Whether the kind is subscribed. */
    readonly enabled: boolean;
    /** Stored parameter values, explicit ones first and a future rule's as fallback. */
    readonly params: EventParameterValues;
    /** Delivery path selected for this subscription, when one was stored. */
    readonly delivery?: DeliveryMode;
    /** True when a future-session rule supplied the subscription. */
    readonly future: boolean;
}
/** Persisted subscriptions, parameter values, queues, logs, timers, and rules. */
export declare class DaybreakSentinelStore {
    private document;
    private writing;
    private readonly file;
    private readonly changeListeners;
    private constructor();
    /**
     * Open (or create, or migrate) the document in one state directory.
     * @param stateDir - absolute directory holding the document.
     * @returns the opened store.
     * @throws DaybreakSentinelError `STATE_INVALID` when the directory is relative or the document is unreadable.
     */
    static open(stateDir: string): Promise<DaybreakSentinelStore>;
    /** ISO timestamp of the last committed write. */
    get updatedAt(): string;
    /**
     * Observe every durable document write.
     * @param listener - called after a write commits; it must not mutate the store.
     * @returns a disposer that removes the listener.
     */
    onChange(listener: () => void): () => void;
    /** Every session id the document knows. */
    sessionIds(): readonly string[];
    /** One session's gate state; an unknown session reads as empty. */
    session(sessionId: string): SessionRecord;
    /** Context subscriptions of one session; a missing kind means off. */
    contexts(sessionId: string): Readonly<Record<string, boolean>>;
    /** Named external-event subscriptions owned by one session. */
    contextSubscriptions(sessionId: string): readonly EventSubscriptionRecord[];
    /** Named subscriptions for one external kind, plus legacy boolean state. */
    contextSubscriptionsForKind(sessionId: string, kind: string): readonly EventSubscriptionRecord[];
    /** Insert or replace one external-event subscription. */
    putContextSubscription(record: EventSubscriptionRecord): Promise<void>;
    /** Remove one external-event subscription by id. */
    removeContextSubscription(sessionId: string, id: string): Promise<void>;
    /**
     * Resolve one session's subscription for a kind, including future rules.
     * @param sessionId - subscriber session.
     * @param kind - registered kind.
     * @returns the explicit state, or the future rule that applies.
     */
    subscription(sessionId: string, kind: string): ResolvedSubscription;
    /** Every future-session subscription rule. */
    futureSubscriptions(): readonly FutureSubscription[];
    /**
     * Subscribe or unsubscribe one context kind for one session.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param enabled - false unsubscribes it and blocks a future rule for this session.
     * @returns after the document is durable.
     */
    setContext(sessionId: string, kind: string, enabled: boolean): Promise<void>;
    /**
     * Store source-defined parameter values for one subscription.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param params - parameter values.
     * @returns after the document is durable.
     */
    setSubscriptionParams(sessionId: string, kind: string, params: EventParameterValues): Promise<void>;
    /**
     * Store the delivery path for one session's subscription.
     * @param sessionId - target session.
     * @param kind - registered kind.
     * @param delivery - direct or queue.
     * @returns after the document is durable.
     */
    setSubscriptionDelivery(sessionId: string, kind: string, delivery: DeliveryMode): Promise<void>;
    /**
     * Record that one session exists now in memory. Existing records keep their
     * first time. The next document write persists the observation.
     * @param sessionId - target session.
     * @param at - observation time.
     */
    markSessionSeen(sessionId: string, at: number): void;
    /**
     * Record one session observation and persist it.
     * @param sessionId - target session.
     * @param at - observation time.
     * @returns after the document is durable when the record changed.
     */
    noteSession(sessionId: string, at: number): Promise<void>;
    /**
     * Record which session created another session through DaybreakSentinel.
     * @param sessionId - the created session.
     * @param creatorSessionId - the requesting session.
     * @returns after the document is durable.
     */
    setSessionCreatedBy(sessionId: string, creatorSessionId: string): Promise<void>;
    /** Session that created one session through DaybreakSentinel, when known. */
    sessionCreatedBy(sessionId: string): string | undefined;
    /**
     * Add a future-session subscription rule.
     * @param kind - kind future sessions subscribe.
     * @param params - parameter values applied to those subscriptions.
     * @param createdAt - rule creation time.
     * @returns the stored rule.
     */
    addFutureSubscription(kind: string, params: EventParameterValues, createdAt: number, groupId?: string): Promise<FutureSubscription>;
    /**
     * Remove one future-session subscription rule.
     * @param id - rule identity.
     * @returns after the document is durable.
     */
    removeFutureSubscription(id: string): Promise<void>;
    /** Every persisted turn subscription. */
    turnSubscriptions(): readonly TurnSubscriptionRecord[];
    /** Insert or replace one turn subscription by identity. */
    putTurnSubscription(record: TurnSubscriptionRecord): Promise<void>;
    /** Remove one turn subscription by identity. */
    removeTurnSubscription(id: string): Promise<void>;
    /** Every named subscription to a rule-generated event. */
    ruleSubscriptions(): readonly RuleSubscriptionRecord[];
    /** Named rule-event subscriptions owned by one subscriber session. */
    ruleSubscriptionsForSession(sessionId: string): readonly RuleSubscriptionRecord[];
    /** Named rule-event subscriptions pointing at one rule definition. */
    ruleSubscriptionsForRule(ruleId: string): readonly RuleSubscriptionRecord[];
    /** Insert or replace one named rule-event subscription by identity. */
    putRuleSubscription(record: RuleSubscriptionRecord): Promise<void>;
    /** Remove one named rule-event subscription by identity. */
    removeRuleSubscription(id: string): Promise<void>;
    /** Resolve the root message id of one previously delivered envelope. */
    messageRoot(messageId: string): string | undefined;
    /** Remember the root message id of every new envelope. */
    rememberMessageRoot(messageId: string, rootId: string): Promise<void>;
    /** Every session group, in creation order. */
    groups(): readonly SessionGroup[];
    /** One group by identity. */
    group(id: string): SessionGroup | undefined;
    /** Group id a session belongs to, or undefined. */
    groupOf(sessionId: string): string | undefined;
    /** Session-id to group-id map. */
    groupMap(): Readonly<Record<string, string>>;
    /** Groups one session belongs to. */
    groupsFor(sessionId: string): readonly SessionGroup[];
    /** Create one empty global group. Joining a session is a separate membership write. */
    createGroup(name: string, at: number): Promise<SessionGroup>;
    /** Rename one group. */
    renameGroup(id: string, name: string, at: number): Promise<SessionGroup>;
    /** Add one member and move it out of any previous group. */
    addGroupMember(groupId: string, sessionId: string, at: number): Promise<SessionGroup>;
    /** Remove one member from a group and leave it ungrouped. */
    removeGroupMember(groupId: string, sessionId: string, at: number): Promise<void>;
    /**
     * Assign one session to a target group, or clear its membership, in one
     * durable write. Groups are ownerless, so leaving never transfers ownership
     * and an empty group stays available for later members.
     * @param sessionId - session changing its own membership.
     * @param groupId - target group, or null to leave every group.
     * @param at - mutation time.
     */
    assignSessionGroup(sessionId: string, groupId: string | null, at: number): Promise<void>;
    /** Remove one session from whichever group holds it. */
    removeSessionFromAnyGroup(sessionId: string, at: number): Promise<void>;
    /** Delete one group; members become ungrouped and keep their data. */
    deleteGroup(id: string): Promise<void>;
    private putGroup;
    /** Persistent Host settings. */
    settings(): GateSettings;
    /** Replace the HTTP-poll hostname allowlist. */
    setHttpAllowedHosts(hosts: readonly string[], at: number): Promise<GateSettings>;
    /** Replace the UI-selected delivery path for external context publications. */
    setPublishDelivery(delivery: DeliveryMode, at: number): Promise<GateSettings>;
    /**
     * Remove every subscription, parameter value, queue entry, and future rule of one kind.
     * Event-log history stays intact.
     */
    purgeKind(kind: string): Promise<void>;
    /** Remove queued direct events of one definition family and identity. */
    purgeDirectQueue(kind: string, key: 'timerId' | 'absenceId', id: string): Promise<void>;
    /** Whether any session queue still holds one event id. */
    eventStillQueued(eventId: string): boolean;
    /**
     * Drop one event id from every session queue, used only by the TTL fallback
     * of a pending retirement.
     * @param eventId - the event identity.
     * @returns after the document is durable when a copy existed.
     */
    dropQueuedEvent(eventId: string): Promise<void>;
    /**
     * Append one event-log row for one session, newest first.
     * @param sessionId - target session.
     * @param entry - the row.
     * @returns after the document is durable.
     */
    logEvent(sessionId: string, entry: EventLogEntry): Promise<void>;
    /** One session's recent event-log rows, newest first. */
    events(sessionId: string): readonly EventLogEntry[];
    /** The queue of one session. */
    queue(sessionId: string): QueueRecord;
    /**
     * Replace one session's queue.
     * @param sessionId - target session.
     * @param mutate - receives the current queue and returns the next one.
     * @returns after the document is durable.
     */
    mutateQueue(sessionId: string, mutate: (queue: QueueRecord) => QueueRecord): Promise<void>;
    /** Every timer instance. */
    timers(): readonly TimerInstance[];
    /** One timer instance by identity. */
    timer(id: string): TimerInstance | undefined;
    /**
     * Insert or replace one timer instance.
     * @param timer - complete instance.
     * @returns after the document is durable.
     */
    putTimer(timer: TimerInstance): Promise<void>;
    /**
     * Remove one timer instance.
     * @param id - timer identity.
     * @returns after the document is durable.
     */
    removeTimer(id: string): Promise<void>;
    /** Every timer preset. */
    presets(): readonly TimerPreset[];
    /** One timer preset by identity. */
    preset(id: string): TimerPreset | undefined;
    /**
     * Insert or replace one timer preset.
     * @param preset - complete preset.
     * @returns after the document is durable.
     */
    putPreset(preset: TimerPreset): Promise<void>;
    /**
     * Remove one timer preset. Adopted instances keep running.
     * @param id - preset identity.
     * @returns after the document is durable.
     */
    removePreset(id: string): Promise<void>;
    /** Every absence watcher. */
    absences(): readonly AbsenceTimer[];
    /** One absence watcher by identity. */
    absence(id: string): AbsenceTimer | undefined;
    /**
     * Insert or replace one absence watcher.
     * @param absence - complete watcher.
     * @returns after the document is durable.
     */
    putAbsence(absence: AbsenceTimer): Promise<void>;
    /**
     * Remove one absence watcher.
     * @param id - watcher identity.
     * @returns after the document is durable.
     */
    removeAbsence(id: string): Promise<void>;
    /** Latest publication time of every observed kind. */
    lastSeenByKind(): Readonly<Record<string, number>>;
    /**
     * Record publications of one or more kinds and re-arm every affected watcher.
     * @param kinds - published kinds.
     * @param at - publication time.
     * @returns after the document is durable.
     */
    noteKindsSeen(kinds: readonly string[], at: number): Promise<void>;
    /** Every custom-event rule. */
    rules(): readonly EventRule[];
    /** One rule by identity. */
    rule(id: string): EventRule | undefined;
    /**
     * Insert or replace one rule.
     * @param rule - complete rule.
     * @returns after the document is durable.
     */
    putRule(rule: EventRule): Promise<void>;
    /**
     * Patch a stored rule and return the result.
     * @param id - rule identity.
     * @param patch - fields to replace.
     * @param updatedAt - change time.
     * @param unset - optional fields to remove entirely.
     * @returns the updated rule.
     * @throws DaybreakSentinelError `RULE_UNKNOWN` when no rule has the id.
     */
    patchRule(id: string, patch: Partial<EventRule>, updatedAt: number, unset?: readonly (keyof Pick<EventRule, 'nextDueAt' | 'lastError' | 'expiresAt' | 'script'>)[]): Promise<EventRule>;
    /**
     * Remove one rule.
     * @param id - rule identity.
     * @returns after the document is durable.
     */
    removeRule(id: string): Promise<void>;
    /**
     * Apply one read-modify-write mutation under the store's serialization.
     * @param mutate - receives the current document and returns the next one.
     * @returns after the document is durable.
     */
    update(mutate: (document: GateDocument) => GateDocument): Promise<void>;
    /**
     * Serialize one read-modify-write mutation.
     * @param mutate - receives the current document and returns the next one.
     * @returns after the rename settles.
     */
    private change;
}
//# sourceMappingURL=state.d.ts.map