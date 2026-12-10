/**
 * The DaybreakSentinel time engine.
 *
 * It owns per-session timer instances, reusable timer presets, absence
 * watchers, and the recurrence arithmetic they share with custom-event rules.
 * It does not import the native DSH Schedule: recurring expressions use the
 * vendored general RRULE/Temporal wrapper (`@deepseek-ai/dsh-util-time`), and
 * the firing loop belongs to this plugin.
 *
 * Timers inject into their owner only. They are not subscribable kinds, and a
 * timer fire never feeds the absence `lastSeen` map.
 *
 * @module @trisetide/daybreak-sentinel/time-engine
 */
import { RRule } from '@deepseek-ai/dsh-util-time';
import type { AbsenceDraft, AbsencePatch, AbsenceTimer, ContextEvent, DeliveryMode, EventRule, TimerDraft, TimerInstance, TimerPatch, TimerPreset, TimerSchedule, TimerSnapshot } from './types.ts';
import type { DaybreakSentinelStore } from './state.ts';
import type { DirectEventInput } from './context-bus.ts';
/** Limits and timing the time engine observes. */
export interface TimeEngineOptions {
    /** Persisted timers, presets, absence watchers, and last-seen map. */
    readonly store: DaybreakSentinelStore;
    /** Owner-only injection used by timers and absence watchers. */
    readonly deliver: (sessionId: string, input: DirectEventInput, delivery: DeliveryMode) => Promise<string | undefined>;
    /** Diagnostics sink. */
    readonly onError: (message: string) => void;
    /** Maximum timer instances one session may own. */
    readonly maxTimersPerSession: number;
    /** Maximum presets in the shared library. */
    readonly maxPresets: number;
    /** Maximum absence watchers one session may own. */
    readonly maxAbsencesPerSession: number;
}
/** One computed schedule state at a point in time. */
export interface ScheduleState {
    /** Latest due occurrence at or before the decision, when one exists. */
    readonly dueAt: number | null;
    /** First future occurrence, or null when the schedule is exhausted. */
    readonly nextDueAt: number | null;
    /** Number of skipped occurrences collapsed into the single due firing. */
    readonly missed: number;
}
/**
 * Complete a bare RRULE line with a DTSTART in its zone.
 * @param expression - two-line DTSTART/RRULE text or one RRULE line.
 * @param timeZone - zone used when DTSTART is absent.
 * @param anchor - instant the generated DTSTART uses.
 * @returns the complete two-line expression.
 */
export declare function rruleExpression(expression: string, timeZone: string, anchor: number): string;
/**
 * Parse and validate one recurrence expression.
 * @param expression - two-line or bare RRULE text.
 * @param timeZone - zone used when DTSTART is absent.
 * @param anchor - instant used by a generated DTSTART.
 * @returns the parsed rule.
 */
export declare function parseRRule(expression: string, timeZone: string, anchor: number): RRule;
/**
 * Validate and normalize one timer schedule from caller fields.
 * @param schedule - persisted schedule candidate.
 * @returns the normalized schedule.
 */
export declare function normalizeSchedule(schedule: TimerSchedule): TimerSchedule;
/**
 * Compute the first firing at or after an anchor.
 * @param schedule - normalized schedule.
 * @param anchor - creation or update instant.
 * @returns first due instant, or null when exhausted.
 */
export declare function firstDue(schedule: TimerSchedule, anchor: number): number | null;
/**
 * Compute the first firing strictly after one instant.
 * @param schedule - normalized schedule.
 * @param after - lower bound in milliseconds.
 * @param anchor - schedule anchor used by `seconds`.
 * @returns next due instant, or null when exhausted.
 */
export declare function nextAfter(schedule: TimerSchedule, after: number, anchor: number): number | null;
/**
 * Resolve the latest due occurrence and the first future one.
 *
 * One missed run of a repeating schedule collapses into a single firing; the
 * count reports how many occurrences were skipped so the panel can explain it.
 * @param schedule - normalized schedule.
 * @param anchor - creation/update instant.
 * @param committed - previously scheduled instant, or null for a fresh timer.
 * @param now - decision instant.
 * @returns due and next instants.
 */
export declare function resolveSchedule(schedule: TimerSchedule, anchor: number, committed: number | null, now: number): ScheduleState;
/** The validating owner of timers, presets, and absence watchers. */
export declare class TimeEngine {
    private ticking;
    private readonly options;
    /** @param options - store, owner injection, limits, and diagnostics. */
    constructor(options: TimeEngineOptions);
    /**
     * Rebuild every enabled timer's next due time and fire one catch-up round.
     * @param now - recovery instant.
     */
    recover(now?: number): Promise<void>;
    /**
     * Fire every due timer and absence watcher once.
     * @param now - decision instant.
     */
    tick(now?: number): Promise<void>;
    /**
     * Read one session's timer surface.
     * @param sessionId - owner session.
     * @returns owned timers, the shared preset library, and owned absence watchers.
     */
    snapshot(sessionId: string): TimerSnapshot;
    /**
     * Create one timer owned by a session.
     * @param sessionId - owner session.
     * @param draft - name, content, and exactly one schedule field.
     * @returns the stored timer.
     * @throws DaybreakSentinelError `TIMER_INVALID` or `LIMIT_EXCEEDED`.
     */
    createTimer(sessionId: string, draft: TimerDraft, meta?: {
        readonly createdBySessionId?: string;
    }): Promise<TimerInstance>;
    /**
     * Create one timer from an already-validated schedule.
     * @param sessionId - owner session.
     * @param draft - name, content, and wake choice.
     * @param schedule - validated schedule.
     * @param now - creation instant.
     * @param presetId - adopted preset identity, when any.
     * @param meta - creation audit carried by a cross-session request.
     * @returns the stored timer.
     */
    private createTimerWithSchedule;
    /**
     * Change one timer owned by a session.
     * @param sessionId - owner session.
     * @param id - timer identity.
     * @param patch - fields to change; a schedule field replaces the schedule.
     * @returns the stored timer.
     */
    updateTimer(sessionId: string, id: string, patch: TimerPatch): Promise<TimerInstance>;
    /**
     * Pause or resume one timer.
     * @param sessionId - owner session.
     * @param id - timer identity.
     * @param enabled - false pauses.
     * @returns the stored timer.
     */
    setTimerEnabled(sessionId: string, id: string, enabled: boolean): Promise<TimerInstance>;
    /**
     * Remove one timer.
     * @param sessionId - owner session.
     * @param id - timer identity.
     */
    cancelTimer(sessionId: string, id: string): Promise<void>;
    /**
     * Create one reusable preset.
     * @param sessionId - creating session.
     * @param draft - template fields.
     * @returns the stored preset.
     */
    createPreset(sessionId: string, draft: TimerDraft, meta?: {
        readonly createdBySessionId?: string;
    }): Promise<TimerPreset>;
    /**
     * Change one preset. Adopted instances keep their own content and schedule.
     * @param sessionId - session that owns or adopts the preset.
     * @param id - preset identity.
     * @param patch - fields to replace.
     * @returns the stored preset.
     */
    updatePreset(sessionId: string, id: string, patch: TimerPatch): Promise<TimerPreset>;
    /**
     * Adopt one preset into an independent timer owned by the caller.
     * @param sessionId - adopting session.
     * @param presetId - template identity.
     * @returns the independent timer instance.
     */
    adoptPreset(sessionId: string, presetId: string): Promise<TimerInstance>;
    /**
     * Delete one preset. Already adopted timers keep running.
     * @param sessionId - deleting session.
     * @param presetId - template identity.
     */
    deletePreset(sessionId: string, presetId: string): Promise<void>;
    /**
     * Create one absence watcher.
     * @param sessionId - owner session.
     * @param draft - watched kinds and quiet period.
     * @returns the stored watcher.
     */
    createAbsence(sessionId: string, draft: AbsenceDraft, meta?: {
        readonly createdBySessionId?: string;
    }): Promise<AbsenceTimer>;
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
     */
    cancelAbsence(sessionId: string, id: string): Promise<void>;
    /**
     * Fire one due timer once and persist its next state.
     * @param timer - the due timer.
     * @param now - decision instant.
     * @param missed - skipped occurrences collapsed into this firing.
     */
    private fire;
    /**
     * Fire one absence watcher when its quiet period elapsed.
     * @param watcher - the watcher.
     * @param now - decision instant.
     */
    private tickAbsence;
    /**
     * Retire one timer or absence whose final event reached a terminal outcome.
     * @param event - the settled queued event.
     * @returns after any matching definition is removed.
     */
    settlePendingRetire(event: ContextEvent): Promise<void>;
    /**
     * Apply the deferred-retire rules that do not need a settle callback:
     * remove definitions whose event already left every queue, and drop events
     * that outlived their TTL before retiring the definition.
     * @param now - decision instant.
     */
    sweepPendingRetires(now?: number): Promise<void>;
    private requireTimer;
    private requireAbsence;
}
/**
 * Normalize an absence watch set.
 * @param kinds - watched kinds, or `['*']`.
 * @returns the validated kind list.
 */
export declare function normalizeAbsenceKinds(kinds: readonly string[]): readonly string[];
/**
 * Build one schedule from caller fields.
 * @param draft - timer or preset draft; accepts either a persisted schedule or the individual fields.
 * @param now - creation instant.
 * @returns the normalized schedule.
 */
export declare function scheduleFromDraft(draft: TimerDraft & {
    readonly schedule?: TimerSchedule;
}, now: number): TimerSchedule;
/**
 * Resolve one rule's next due time and persist-friendly state.
 * @param rule - stored rule with a time trigger.
 * @param now - decision instant.
 * @returns due and next instants.
 */
export declare function ruleScheduleState(rule: EventRule, now: number): ScheduleState;
//# sourceMappingURL=time-engine.d.ts.map