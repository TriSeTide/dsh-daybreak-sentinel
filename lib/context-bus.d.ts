/**
 * The daybreak sentinel's delivery bus: generic event-envelope normalization,
 * provider publications, per-session queues and cursors, subscription and
 * visibility filtering, dedupe, TTL, and the one merged snapshot inserted once
 * the target is idle.
 *
 * Delivery is subscription AND visibility: a session receives an event only
 * when it subscribed the kind, and only when the publisher's visibility still
 * allows it. A publisher can narrow the target set, never widen it. The
 * event's source and origin are metadata for attribution, logging, dedupe, and
 * causality; they never filter delivery.
 *
 * Active events are coalesced while the Agent is idle. The first buffered event
 * starts a quiet-window timer; further events inside that window extend it, and
 * `maxWaitMs` caps the total postponement. A busy Agent is never given a second
 * turn and never receives the buffer mid-turn: its events stay queued until the
 * Agent becomes idle, then the next window either opens one follow-up turn for
 * active events or inserts the merged snapshot without waking for passive ones.
 * Only the turn carrying the wake-up message drains the buffer: a user turn
 * that starts first leaves the queued events untouched.
 * Direct events bypass the queue: they insert into the Agent's next step,
 * steering an idle Agent only when the event is active and waiting passively
 * otherwise; they never land in the next-turn list.
 *
 * @module @trisetide/daybreak-sentinel/context-bus
 */
import type { Context } from '@deepseek-ai/cordis';
import type { Session } from '@deepseek-ai/dsh-session';
import type { ContentBlock, ContextFormed, UserMessage } from '@deepseek-ai/dsh-llm';
import type { ContextEvent, ContextEventInput, ContextKindRegistration, ContextOrigin, DeliveryMode, PublishReceipt, ResolvedContextKind } from './types.ts';
import type { DaybreakSentinelStore } from './state.ts';
declare module '@deepseek-ai/dsh-llm/types' {
    interface MessageSourceMap {
        'daybreak-sentinel-context-relay': {
            kind: 'daybreak-sentinel-context-relay';
        } & ContextFormed;
    }
}
/** Source kind of every relay message: the wake-up and the merged snapshot. */
export declare const RELAY_SOURCE = "daybreak-sentinel-context-relay";
/** Section name the merged snapshot contributes. */
export declare const RELAY_SECTION = "daybreak-sentinel-context-relay";
/** Traffic defaults for kinds that do not declare their own. */
export interface ContextDefaults {
    /** Default age ceiling for an undelivered event. */
    readonly ttlMs: number;
    /** Default per-event size ceiling. */
    readonly maxBytes: number;
    /** Default undelivered events retained per session. */
    readonly maxQueueDepth: number;
}
/** The Agent surface the bus reads: identity, lifecycle state, and step insertion. */
export interface ContextAgent {
    /** Live session whose queue this Agent drains. */
    readonly session: Session;
    /** `idle` may receive one wake-up; `running` never does while busy. */
    readonly status: 'idle' | 'running';
    /** Insert one message at the next step boundary and wake an idle Agent. */
    steer(message: UserMessage): void;
    /** Insert one message at the next step boundary without waking the Agent. */
    inject(message: UserMessage): void;
    /** Queue one follow-up turn; the batch window calls this at most once. */
    followup(message: UserMessage): void;
}
/** Options one bus instance reads. */
export interface ContextBusOptions {
    /** Host context whose listeners and timer owners the bus registers. */
    readonly ctx: Context;
    /** Persisted queues, subscriptions, and the event log. */
    readonly store: DaybreakSentinelStore;
    /** Live-agent lookup; a persisted session has no Agent. */
    readonly agentOf: (sessionId: string) => ContextAgent | undefined;
    /**
     * Resolve or load one Agent by session id. Direct delivery uses this so a
     * cold group member is opened on demand instead of being classified offline.
     */
    readonly ensureAgent?: (sessionId: string) => Promise<ContextAgent>;
    /** Every session a publication may target. */
    readonly candidates: () => readonly string[];
    /** Traffic defaults. */
    readonly defaults: ContextDefaults;
    /** Maximum events merged into one snapshot. */
    readonly maxEventsPerSnapshot: number;
    /** Maximum bytes of one merged snapshot. */
    readonly maxSnapshotBytes: number;
    /** Quiet window after the first active event, in milliseconds. */
    readonly batchMs: number;
    /** Total postponement ceiling from the first active event, in milliseconds. */
    readonly maxWaitMs: number;
    /**
     * Settle notification after one queued event was consumed or dropped. A
     * pending-retire definition removes itself only after this fires, so the
     * final event is never purged before delivery.
     */
    readonly onSettled?: (outcome: 'consumed' | 'dropped', event: ContextEvent) => Promise<void> | void;
}
/** One owner-only injection that is not routed through subscriptions. */
export interface DirectEventInput {
    /** Log/persistence kind, such as `agent.timer`. It need not be registered. */
    readonly kind: string;
    /** Producer identity for the log. */
    readonly source: string;
    /** One-line summary shown to the model. */
    readonly summary: string;
    /** Structured body. */
    readonly params?: unknown;
    /** Publisher/session provenance of this direct event. */
    readonly origin?: ContextOrigin;
    /** Admitted content blocks injected with the snapshot. */
    readonly content?: ContentBlock[];
    /** True opens a turn after the batch window. */
    readonly active: boolean;
    /** Dedupe identity within kind and source. */
    readonly dedupeKey?: string;
    /** Age ceiling for the queued injection. */
    readonly ttlMs?: number;
}
/**
 * Publish, queue, and inject context events.
 *
 * Queue mutations for one session are serialized: a publication and a step
 * injection can interleave on the event loop, and neither may overwrite the
 * other's write.
 */
export declare class ContextBus {
    private readonly options;
    private readonly kinds;
    private readonly pendingWake;
    private readonly wakeTimers;
    private readonly queueChains;
    private readonly coldLoads;
    private attached;
    private disposed;
    /** @param options - context, store, session lookup, limits, and batching. */
    constructor(options: ContextBusOptions);
    /**
     * Declare one publishable kind.
     * @param registration - kind name, description, and delivery limits.
     * @returns a disposer that removes the declaration.
     * @throws Error when the kind is empty or already declared, which is a provider bug.
     */
    registerKind(registration: ContextKindRegistration): () => void;
    /** Registered kinds as the panel lists them. */
    listKinds(): readonly ResolvedContextKind[];
    /** One registered kind, when this Host knows it. */
    kind(kind: string): ResolvedContextKind | undefined;
    /**
     * Wake one idle session that has an active queued event.
     * @param sessionId - target session.
     */
    wakeSession(sessionId: string): void;
    /** Whether one kind is registered. */
    hasKind(kind: string): boolean;
    /**
     * Deliver one owner-only event directly into a resolved Agent's inbox. No
     * queue, no retry, and no offline state: a cold Session is loaded first and
     * a failure is raised to the caller.
     * @param sessionId - receiving session.
     * @param input - event to inject.
     * @returns undefined after the target Agent accepted the injection.
     */
    deliverNow(sessionId: string, input: DirectEventInput): Promise<undefined>;
    /**
     * Deliver one owner-only event through the selected path.
     * @param sessionId - receiving session.
     * @param input - event to inject.
     * @param mode - direct insert or durable queue buffer.
     * @returns the queued event id, or undefined after direct insertion.
     */
    deliver(sessionId: string, input: DirectEventInput, mode?: DeliveryMode): Promise<string | undefined>;
    /**
     * Publish one event directly to every currently subscribed and visible
     * Session. This is the rule-path counterpart to {@link deliverNow}: no queue,
     * no TTL, no retry, and a failure is counted per recipient.
     */
    publishNow(input: ContextEventInput): Promise<PublishReceipt>;
    /** Deliver one already-normalized event directly to one Agent. */
    private deliverEventNow;
    /**
     * Attach the global pre-step, status, and timer owners. Calling it again is a no-op.
     */
    attach(): void;
    /** Cancel every quiet-window timer owned by this bus. */
    dispose(): void;
    /**
     * Publish one event to every subscribed, visible session.
     * @param input - the publication.
     * @returns delivery accounting for the publication.
     * @throws DaybreakSentinelError `CONTEXT_UNKNOWN`, `EVENT_INVALID`, `EVENT_PAYLOAD_INVALID`, or `EVENT_TOO_LARGE`.
     */
    publish(input: ContextEventInput, mode?: DeliveryMode): Promise<PublishReceipt>;
    /**
     * Queue one owner-only injection without routing it through subscriptions.
     * Timer and absence events use this path: they belong to their owner and are
     * not subscribable kinds.
     * @param sessionId - owner session.
     * @param input - the injection.
     * @returns the queued event id, or undefined when dedupe suppressed it.
     */
    deliverDirect(sessionId: string, input: DirectEventInput): Promise<string | undefined>;
    /** Normalize one direct event without touching a queue. */
    private normalizeDirect;
    /**
     * Build and consume one session's merged snapshot.
     * @param agent - Agent whose undelivered events are injected.
     * @returns the snapshot message and the number of consumed events.
     */
    private drain;
    /**
     * Arm or extend one session's quiet-window timer after a buffered event.
     * @param sessionId - session that accepted a buffered event.
     */
    private schedule;
    /**
     * Replace the timer for one batching window, preserving its start time.
     * @param sessionId - target session.
     * @param firstAt - when the current window started.
     */
    private arm;
    /**
     * Close one batching window: wake a new turn for active events, or insert the
     * merged snapshot into an idle Agent for passive events only.
     * @param sessionId - session whose quiet window closed.
     */
    private flush;
    /**
     * Re-arm every persisted queue that still holds a live event. Startup calls
     * this so a buffered delivery survives a Host restart instead of waiting for
     * the Conversation to be opened again.
     */
    recover(): void;
    /**
     * Load one cold target so its buffered events are not stranded until the
     * Conversation is opened. A cold Session is idle by definition.
     * @param sessionId - buffered target without a live Agent.
     */
    private loadCold;
    /**
     * Open one follow-up turn whose first pre-step inserts the buffered snapshot.
     * @param agent - idle Agent that accepted active events.
     */
    private wake;
    /**
     * Insert a passive-only merged snapshot into an idle Agent without waking it.
     * @param agent - idle Agent holding queued passive events.
     */
    private insertBuffered;
    /**
     * Re-arm the batch for one Agent that just became idle with events queued.
     * @param agent - Agent whose status flipped to idle.
     */
    private resume;
    /** Cancel the timer and pending-wake marker for one session. */
    private clearWake;
    /** Whether one session has an active, unexpired queued event. */
    private hasLiveActiveEvent;
    /** Whether one session has any unexpired queued event. */
    private hasLiveEvent;
    /** The TTL one queued event observes. */
    private ttlOf;
    /**
     * Remove every earlier relay snapshot from one Agent's visible surface, so
     * the new snapshot replaces the previous turn's annotation instead of
     * accumulating beside it.
     * @param agent - Agent whose surface is rewritten.
     */
    private retireSnapshots;
    private subscribed;
    private normalize;
    private fail;
    private log;
    private withQueue;
    /** Notify the owner that one queue entry reached a terminal outcome. */
    private settle;
}
//# sourceMappingURL=context-bus.d.ts.map