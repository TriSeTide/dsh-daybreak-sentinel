/**
 * The merged custom-event / rule engine formerly known as Event-Scripts.
 *
 * A rule is a declarative trigger, a list of conditions, a content template,
 * and an optional isolated script. It observes internal DSH events, its own
 * time/absence conditions, HTTP polls, and authenticated webhook calls. Only
 * the event it generates (`agent.script.<ruleId>`) is registered as a
 * subscribable context kind; raw internal event payloads never reach a
 * subscriber.
 *
 * Generated events are published through DaybreakSentinel, so they also feed the
 * event log and any matching subscription. Rules cannot trigger on their own
 * generated events: the internal listeners only see DSH lifecycle events, not
 * published context events.
 *
 * @module @trisetide/daybreak-sentinel/rules
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ContextEvent, EventRule, EventRuleDraft, EventRulePatch, RuleCondition, RuleSubscriptionDraft, RuleSubscriptionPatch, RuleSubscriptionRecord, RuleTestResult, RuleTriggerContext } from './types.ts';
import type { ContextBus } from './context-bus.ts';
import type { DaybreakSentinelStore } from './state.ts';
/** Rule engine limits and external-trigger policy. */
export interface RuleEngineOptions {
    /** Host context that owns the internal listeners. */
    readonly ctx: Context;
    /** Persisted rule definitions. */
    readonly store: DaybreakSentinelStore;
    /** Publication and kind registration for generated events. */
    readonly bus: ContextBus;
    /** Diagnostics sink. */
    readonly onError: (message: string) => void;
    /** Maximum rules one session may own. */
    readonly maxRulesPerSession: number;
    /** Hostnames an HTTP-poll trigger may reach; empty denies every URL. */
    readonly httpAllowedHosts: () => readonly string[];
    /** HTTP poll timeout. */
    readonly httpTimeoutMs: number;
    /** Largest HTTP poll response body. */
    readonly httpMaxBytes: number;
}
/**
 * Generated kind name of one rule.
 * @param ruleId - rule identity.
 * @returns the stable `agent.script.<sanitized>` kind.
 */
export declare function ruleKind(ruleId: string): string;
/**
 * Read one dot path from a value.
 * @param value - root value.
 * @param path - dot-separated path.
 * @returns the value at the path, or undefined.
 */
export declare function pathValue(value: unknown, path: string): unknown;
/** The validating owner of custom-event rules. */
export declare class RuleEngine {
    private readonly kinds;
    private readonly polls;
    private readonly composites;
    private readonly compositeClocks;
    private readonly firing;
    private disposed;
    private readonly options;
    /** @param options - context, store, bus, limits, and HTTP policy. */
    constructor(options: RuleEngineOptions);
    /**
     * Register the stored rules' kinds and trigger listeners. Polls and time
     * schedules are armed from the persisted definitions.
     */
    start(): void;
    /** Stop every poll and drop every generated kind. */
    dispose(): void;
    /**
     * Evaluate every time, absence, and composite rule once.
     * @param now - decision instant.
     */
    tick(now?: number): Promise<void>;
    /** Every rule owned by one session, without the webhook secret hash. */
    list(sessionId: string): readonly EventRule[];
    /** Named subscriptions owned by one session. */
    listSubscriptions(sessionId: string): readonly RuleSubscriptionRecord[];
    /**
     * Create one named subscription to a rule's generated event.
     * @param sessionId - subscriber session.
     * @param ruleId - rule definition.
     * @param draft - name, delivery, and wake policy.
     * @returns the persisted subscription.
     */
    createSubscription(sessionId: string, ruleId: string, draft: RuleSubscriptionDraft): Promise<RuleSubscriptionRecord>;
    /**
     * Change one named rule-event subscription.
     * @param sessionId - subscriber session.
     * @param id - subscription identity.
     * @param patch - fields to change.
     * @returns the persisted subscription.
     */
    updateSubscription(sessionId: string, id: string, patch: RuleSubscriptionPatch): Promise<RuleSubscriptionRecord>;
    /**
     * Remove one named rule-event subscription.
     * @param sessionId - subscriber session.
     * @param id - subscription identity.
     * @returns after the document write is durable.
     */
    removeSubscription(sessionId: string, id: string): Promise<void>;
    private requireOwnedSubscription;
    /**
     * Create one rule owned by a session.
     * @param sessionId - owner session.
     * @param draft - declarative definition.
     * @returns the stored rule.
     */
    create(sessionId: string, draft: EventRuleDraft, meta?: {
        readonly createdBySessionId?: string;
    }): Promise<EventRule>;
    /**
     * Change one rule and re-arm its triggers and generated kind.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @param patch - fields to change.
     * @returns the stored rule.
     */
    update(sessionId: string, id: string, patch: EventRulePatch): Promise<EventRule>;
    /**
     * Evaluate one rule against a synthetic trigger without publishing.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @returns the evaluation report.
     */
    test(sessionId: string, id: string): Promise<RuleTestResult>;
    /**
     * Pause or resume one rule.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @param enabled - false pauses.
     * @returns the stored rule.
     */
    setEnabled(sessionId: string, id: string, enabled: boolean): Promise<EventRule>;
    /**
     * Remove one rule and its generated kind.
     * @param sessionId - owner session.
     * @param id - rule identity.
     */
    cancel(sessionId: string, id: string): Promise<void>;
    /**
     * Remove one rule without an ownership check; used by bulk cleanup.
     * @param id - rule identity.
     */
    removeRule(id: string): Promise<void>;
    /**
     * Accept one authenticated webhook call and fire its rule.
     * @param ruleId - target rule.
     * @param token - plain shared secret.
     * @param payload - request body.
     * @returns the evaluation report.
     */
    ingestWebhook(ruleId: string, token: string, payload: unknown): Promise<RuleTestResult>;
    /**
     * Fire one rule when it is currently eligible.
     * @param rule - rule definition.
     * @param context - trigger context.
     * @param now - decision instant.
     * @param test - suppress side effects for a test call.
     * @returns evaluation report.
     */
    private assess;
    /**
     * Publish one generated event and update the rule's runtime counters.
     * @param rule - rule definition.
     * @param context - trigger context.
     * @param content - rendered content.
     * @param now - decision instant.
     * @returns the delivery report.
     */
    private publish;
    private dispatch;
    /**
     * Retire one rule whose final generated event reached a terminal outcome.
     * @param event - the settled queued event.
     * @returns after any matching rule and its generated kind are removed.
     */
    settlePendingRetire(event: ContextEvent): Promise<void>;
    /**
     * Apply the deferred-retire rules that do not need a settle callback.
     * @param now - decision instant.
     */
    sweepPendingRetires(now?: number): Promise<void>;
    /** Remove an auto-deleted rule, its generated kind, and its remaining queue entries. */
    private finalizeRetiredRule;
    /**
     * Explicitly subscribe or unsubscribe the owner to the generated kind.
     * @param sessionId - owner session.
     * @param id - rule identity.
     * @param enabled - true subscribes.
     * @returns the updated rule.
     */
    setSubscribed(sessionId: string, id: string, enabled: boolean): Promise<EventRule>;
    /**
     * Handle one internal event for every matching rule.
     * @param event - exposed internal event name.
     * @param context - trigger context.
     */
    private onInternal;
    private onSessionEvent;
    /**
     * Record one composite child satisfaction and fire when the operator allows.
     * @param rule - composite rule.
     * @param index - satisfied child index.
     * @param context - the child's trigger context.
     * @param now - decision instant.
     * @returns true when the composite just dispatched.
     */
    private satisfyChild;
    private compositeState;
    private compositeComplete;
    /**
     * Advance composite child clocks and absence watchers once.
     * @param rule - composite rule.
     * @param now - decision instant.
     */
    private tickCompositeRule;
    private tickTimeRule;
    private tickAbsenceRule;
    private registerKind;
    /** Re-register the generated kind after a name/wake change. */
    private rebind;
    /** Arm every poll, time clock, and composite state of one enabled rule. */
    private armRule;
    /** Clear every poll, clock, and composite state owned by one rule. */
    private disarmTriggers;
    private pollKey;
    private armPoll;
    private poll;
    private fetchPoll;
    private validateTrigger;
    private validateWhere;
    private validateTemplate;
    private validateScript;
    private requireRule;
}
/**
 * Check one HTTP-poll URL against the Host allowlist.
 * @param url - candidate URL.
 * @param allowed - allowed hostnames.
 * @throws DaybreakSentinelError `RULE_INVALID` when the URL is not permitted.
 */
export declare function assertAllowedUrl(url: string, allowed: readonly string[]): void;
/**
 * Evaluate a rule's declarative conditions.
 * @param conditions - conditions ANDed together.
 * @param context - trigger context.
 * @returns true when every condition passes.
 */
export declare function conditionsPass(conditions: readonly RuleCondition[], context: RuleTriggerContext): boolean;
/**
 * Render one rule template against a trigger context.
 * @param template - text with optional `{{path}}` references.
 * @param context - trigger context.
 * @returns rendered content; never blank.
 */
export declare function renderTemplate(template: string, context: RuleTriggerContext): string;
//# sourceMappingURL=rules.d.ts.map