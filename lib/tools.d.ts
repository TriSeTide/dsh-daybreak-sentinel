/**
 * Model-facing tools of the daybreak sentinel: timers, timer presets, absence
 * watchers, and custom-event rules.
 *
 * The semantic split is explicit in every description: a pure time event uses
 * `timer_*`; a condition or script over internal/external events uses
 * `event_rule_*`. A pure time rule must not be modelled as an event rule.
 *
 * @module @trisetide/daybreak-sentinel/tools
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { AbsenceDraft, AbsencePatch, AbsenceTimer, DeliveryMode, EventQueryFilter, EventQueryResult, EventRule, EventRuleDraft, EventRulePatch, EventParameterValues, RuleTestResult, TimerDraft, TimerInstance, TimerPatch, TimerPreset, TimerSnapshot, CleanupFilter, CleanupResult, SessionCreateResult, SessionInfo, SessionMessage, SessionSendResult, ContextCancelResult, ContextDefinitionKind, ContextDefinitionSummary } from './types.ts';
import type { TurnSubscriptionRecord, TurnUnsubscribeResult, TurnWatcherView } from './turn-subscriptions.ts';
import { describeError } from './errors.ts';
/** Manager operations the tools read and write. */
export interface DaybreakSentinelToolManager {
    /** Read one session's timer surface. */
    timers(sessionId: string): Promise<TimerSnapshot>;
    /** Create one timer. */
    createTimer(sessionId: string, draft: TimerDraft, targetSession?: string): Promise<TimerInstance>;
    /** Change one timer. */
    updateTimer(sessionId: string, id: string, patch: TimerPatch): Promise<TimerInstance>;
    /** Pause or resume one timer. */
    pauseTimer(sessionId: string, id: string, paused: boolean): Promise<TimerInstance>;
    /** Remove one timer. */
    cancelTimer(sessionId: string, id: string): Promise<void>;
    /** Create one timer preset. */
    createTimerPreset(sessionId: string, draft: TimerDraft): Promise<TimerPreset>;
    /** Change one timer preset. */
    updateTimerPreset(sessionId: string, presetId: string, patch: TimerPatch): Promise<TimerPreset>;
    /** Delete one timer preset; adopted timers remain. */
    deleteTimerPreset(sessionId: string, presetId: string): Promise<void>;
    /** Adopt one timer preset. */
    adoptTimerPreset(sessionId: string, presetId: string): Promise<TimerInstance>;
    /** Create one absence watcher. */
    createAbsence(sessionId: string, draft: AbsenceDraft, targetSession?: string): Promise<AbsenceTimer>;
    /** Change one absence watcher. */
    updateAbsence(sessionId: string, id: string, patch: AbsencePatch): Promise<AbsenceTimer>;
    /** Remove one absence watcher. */
    cancelAbsence(sessionId: string, id: string): Promise<void>;
    /** List one session's custom-event rules. */
    rulesFor(sessionId: string): Promise<readonly EventRule[]>;
    /** Create one custom-event rule. */
    createRule(sessionId: string, draft: EventRuleDraft, targetSession?: string): Promise<EventRule>;
    /** Change one custom-event rule. */
    updateRule(sessionId: string, id: string, patch: EventRulePatch): Promise<EventRule>;
    /** Evaluate one rule without publishing. */
    testRule(sessionId: string, id: string): Promise<RuleTestResult>;
    /** Pause or resume one rule. */
    pauseRule(sessionId: string, id: string, paused: boolean): Promise<EventRule>;
    /** Remove one rule. */
    cancelRule(sessionId: string, id: string): Promise<void>;
    /** Explicitly subscribe or unsubscribe the owner to a generated rule kind. */
    setRuleSubscribed(sessionId: string, id: string, subscribed: boolean): Promise<EventRule>;
    /** Group-scoped session tools. */
    sessionList(sessionId: string, signal: AbortSignal): Promise<readonly SessionInfo[]>;
    sessionRead(sessionId: string, targetSessionId: string, maxMessages: number, signal: AbortSignal): Promise<{
        readonly sessionId: string;
        readonly title?: string;
        readonly messages: readonly SessionMessage[];
        readonly hasMore: boolean;
    }>;
    sessionSend(sessionId: string, targets: readonly string[], text: string, signal: AbortSignal, replyTo?: string, delivery?: DeliveryMode): Promise<readonly SessionSendResult[]>;
    sessionCreate(sessionId: string, spec: {
        group?: string;
        preset?: string;
        workspace?: string;
        cwd?: string;
        title?: string;
        provider?: string;
        model?: string;
        reasoningEffort?: string;
        initialMessage?: string;
        delivery?: DeliveryMode;
    }, signal: AbortSignal): Promise<SessionCreateResult>;
    /** Turn subscriptions owned by one session plus watchers of its turns. */
    turnList(sessionId: string): Promise<{
        readonly subscriptions: readonly TurnSubscriptionRecord[];
        readonly watchers: readonly TurnWatcherView[];
    }>;
    /** Add same-group sources to the caller's turn subscription. */
    turnSubscribe(sessionId: string, sources: readonly string[], wake?: boolean): Promise<TurnSubscriptionRecord>;
    /** Remove a turn subscription, selected sources, or every subscription. */
    turnUnsubscribe(sessionId: string, selector: {
        readonly subscriptionId?: string;
        readonly sources?: readonly string[];
    }): Promise<TurnUnsubscribeResult>;
    /** Pause or resume one owned turn subscription. */
    turnSetEnabled(sessionId: string, subscriptionId: string, enabled: boolean): Promise<TurnSubscriptionRecord>;
    /** Bulk cleanup by kinds/name/tag or test data. */
    cleanup(sessionId: string, filter: CleanupFilter): Promise<CleanupResult>;
    /** Read-only recent event log query. */
    events(sessionId: string, filter: EventQueryFilter): Promise<EventQueryResult>;
    /** Unified timer/absence/rule definitions visible to the caller. */
    contextList(sessionId: string, kind?: ContextDefinitionKind): Promise<readonly ContextDefinitionSummary[]>;
    /** Cancel exactly one timer/absence/rule. */
    contextCancel(sessionId: string, kind: ContextDefinitionKind, id: string): Promise<ContextCancelResult>;
}
/** Chinese display name of every tool, registered with the orchestrator when present. */
export declare const TOOL_NAME_ZH: Readonly<Record<string, string>>;
/**
 * Build every DaybreakSentinel tool.
 * @param manager - the Host manager implementing the operations.
 * @returns every model-facing definition.
 */
export declare function buildDaybreakSentinelTools(manager: DaybreakSentinelToolManager): readonly ToolDefinition[];
/**
 * Register DaybreakSentinel tools with the tool service.
 * @param ctx - Host context.
 * @param manager - the manager the tools use.
 */
export declare function registerDaybreakSentinelTools(ctx: Context, manager: DaybreakSentinelToolManager): void;
/** Re-exported for callers that render a tool failure. */
export { describeError as describeToolError };
/** Re-exported parameter-value payload type used by the client. */
export type { EventParameterValues };
//# sourceMappingURL=tools.d.ts.map