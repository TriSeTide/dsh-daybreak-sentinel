/**
 * Group-scoped turn subscriptions.
 *
 * A subscription records one subscriber session and one or more source
 * sessions. Each source carries its own durable cursor, so multiple sources
 * advance independently and one source may feed many subscribers. The engine
 * performs no I/O itself: a store persists records, a reader resolves a closed
 * turn from live or cold Session state, and a sink queues the delivered turn
 * message through DaybreakSentinel.
 *
 * A turn message is one transcript of everything the source Session received or
 * produced during that turn: the opening user message (which precedes
 * `turn/start`), every in-turn user message such as event context,
 * cross-session messages, turn messages, native input, and interjections, plus
 * the assistant output. System prompt fragments are excluded. Turns are closed
 * at the `turn/end` boundary; a turn that ends without visible text advances the
 * cursor without producing a delivery.
 *
 * Cursors are `{turn, seq}` pairs. The pair is persisted after every handled
 * boundary; a repeated `turn/end` (or a restart that replays one) is recognized
 * by `seq` or `turn` and never delivers twice. The sink's dedupe key includes
 * the turn message id for the same reason: a crash between queue acceptance and
 * cursor persistence must not duplicate a message whose queue record survived.
 *
 * ## Host wiring
 *
 * The Host service owns three small adapters:
 * - store: map {@link TurnSubscriptionStore} onto the gate document's
 *   `turnSubscriptions` array (`list`, `put`, `remove`).
 * - reader: `latestCursor` reads the source's latest `turn/end` from a live
 *   `agent.session.snapshotEvents()` or from `sessionController.events`;
 *   `completedTurn` can call {@link extractCompletedTurn}.
 * - sink: convert one {@link TurnDelivery} into `contextBus.deliverDirect`
 *   with the envelope in `params` and the message text as `content`.
 *
 * The service then attaches one global listener:
 * `ctx.on('session/event', (session, event) => { if (event.type === 'turn/end') void turns.onTurnEnd({...}) })`.
 * The source never needs a live Agent at subscription time; group membership
 * is the offline-known check, and the sink queues until the subscriber loads.
 *
 * @module @trisetide/daybreak-sentinel/turn-subscriptions
 */
import type { DeliveryMode, EventSubscriptionRecord } from './types.ts';
/** How one source turn closed. */
export type TurnEndReason = 'completed' | 'aborted' | 'error' | 'blocked' | 'forked' | 'other';
/** Stable refusal codes of the turn-subscription engine. */
export type TurnSubscriptionErrorCode = 'TURN_INVALID' | 'TURN_UNGROUPED' | 'TURN_OUT_OF_GROUP' | 'TURN_GROUP_CHANGED' | 'TURN_UNKNOWN' | 'TURN_LIMIT' | 'TURN_READ_FAILED';
/** One refusal the engine raises for an invalid subscription operation. */
export declare class TurnSubscriptionError extends Error {
    readonly code: TurnSubscriptionErrorCode;
    readonly details?: Readonly<Record<string, unknown>> | undefined;
    /**
     * @param code - stable refusal code.
     * @param message - human-readable explanation.
     * @param details - JSON-serializable context for the caller.
     */
    constructor(code: TurnSubscriptionErrorCode, message: string, details?: Readonly<Record<string, unknown>> | undefined);
}
/** Last handled source boundary: the turn number and the `turn/end` log seq. */
export interface TurnCursor {
    /** Last closed turn handled for this source. */
    readonly turn: number;
    /** Session log seq of that turn's `turn/end`; 0 means no turn was handled. */
    readonly seq: number;
}
/** One watched source and its cursor. */
export interface TurnSource {
    /** Source Session id. */
    readonly sessionId: string;
    /** Cursor of this source, independent of every other source. */
    readonly cursor: TurnCursor;
}
/** One persisted subscription. */
export interface TurnSubscriptionRecord extends Omit<EventSubscriptionRecord, 'kind'> {
    /** The built-in turn-message kind; omitted on legacy test fixtures. */
    readonly kind?: string;
    /** Stable subscription id, also recorded on every delivery. */
    readonly id: string;
    /** Operator-facing name; several subscriptions may watch the same source. */
    readonly name?: string;
    /** Session that receives the deliveries. */
    readonly subscriberSessionId: string;
    /** ElyH session group both ends must still share. */
    readonly groupId: string;
    /** Watched sources and their cursors. */
    readonly sources: readonly TurnSource[];
    /** False pauses delivery without losing cursors. */
    readonly enabled: boolean;
    /** True asks DaybreakSentinel to open a turn after the batch; offline subscribers only queue. */
    readonly wake: boolean;
    /** Delivery path selected from the UI; omitted means direct. */
    readonly delivery?: DeliveryMode;
    /** Creation time in epoch milliseconds. */
    readonly createdAt: number;
    /** Last definition/cursor change in epoch milliseconds. */
    readonly updatedAt: number;
}
/** Input for one named turn-message subscription. */
export interface TurnSubscriptionDraft {
    /** Operator-facing name; several subscriptions may share one event definition. */
    readonly name: string;
    /** Source sessions whose completed turns are forwarded. */
    readonly sources: readonly string[];
    /** True wakes the subscriber when a turn arrives. */
    readonly wake?: boolean;
    /** Delivery path; omitted means direct. */
    readonly delivery?: DeliveryMode;
}
/** Partial change to one named turn-message subscription. */
export interface TurnSubscriptionPatch {
    readonly name?: string;
    readonly sources?: readonly string[];
    readonly wake?: boolean;
    readonly delivery?: DeliveryMode;
}
/** Persistence face the engine writes through. */
export interface TurnSubscriptionStore {
    /** Every persisted record. The engine loads these on construction. */
    list(): readonly TurnSubscriptionRecord[];
    /** Insert or replace one record. */
    put(record: TurnSubscriptionRecord): Promise<void>;
    /** Remove one record. */
    remove(id: string): Promise<void>;
}
/** One completed turn's visible transcript, including every context input. */
export interface TurnMessage {
    /** Globally stable message identity used for the envelope and sink dedupe. */
    readonly messageId: string;
    /** Source Session log seq of the turn's `turn/end`. */
    readonly seq: number;
    /** Visible transcript; empty turns are not delivered. */
    readonly text: string;
    /** Message role marker; a turn message aggregates user inputs and assistant output. */
    readonly role: 'turn';
}
/** One closed turn resolved by the reader. */
export interface CompletedTurn {
    /** Source turn number. */
    readonly turn: number;
    /** Seq of the turn's `turn/start` event. */
    readonly startSeq: number;
    /** Seq of the turn's `turn/end` event. */
    readonly endSeq: number;
    /** How the turn closed. */
    readonly reason: TurnEndReason;
    /** The turn transcript as one message; empty when no visible text was committed. */
    readonly messages: readonly TurnMessage[];
}
/** Live-or-cold Session read used by the engine. */
export interface TurnSubscriptionReader {
    /**
     * Latest completed turn of a source, live or cold.
     * @param sourceSessionId - source Session id.
     * @returns its latest cursor, or undefined before the first completed turn.
     */
    latestCursor(sourceSessionId: string): Promise<TurnCursor | undefined>;
    /**
     * Resolve one closed turn and its visible transcript.
     * @param sourceSessionId - source Session id.
     * @param turn - turn number named by the `turn/end` boundary.
     * @param endSeq - seq of that `turn/end` event.
     * @returns the closed turn, or undefined when it cannot be read.
     */
    completedTurn(sourceSessionId: string, turn: number, endSeq: number): Promise<CompletedTurn | undefined>;
}
/** Envelope carried by every turn delivery, and by `session_read` when it renders one. */
export interface TurnEnvelope {
    /** Envelope family; distinguishes a turn delivery from a direct session message. */
    readonly kind: 'turn';
    /** Subscription that produced the delivery. */
    readonly subscriptionId: string;
    /** Session whose assistant message this is. */
    readonly senderSessionId: string;
    /** Source title at delivery time, when the host can resolve one. */
    readonly senderTitle?: string;
    /** Subscriber session. */
    readonly targetSessionId: string;
    /** Globally stable message identity; usable as a later `replyTo`. */
    readonly messageId: string;
    /** Conversation identity: the ElyH session group id. */
    readonly conversationId: string;
    /** Optional message this delivery answers. */
    readonly replyTo?: string;
    /** Source turn number. */
    readonly turn: number;
    /** Seq of the turn's `turn/end`. */
    readonly turnEndSeq: number;
    /** How the turn closed. */
    readonly reason: TurnEndReason;
    /** Delivery time in epoch milliseconds. */
    readonly createdAt: number;
}
/** One turn message queued for a subscriber. */
export interface TurnDelivery {
    /** Receiving session. */
    readonly subscriberSessionId: string;
    /** Source session. */
    readonly sourceSessionId: string;
    /** Subscription identity. */
    readonly subscriptionId: string;
    /** Source turn number. */
    readonly turn: number;
    /** Seq of the turn's `turn/end`. */
    readonly endSeq: number;
    /** The turn transcript message. */
    readonly message: TurnMessage;
    /** Envelope to persist in the event params and show in `session_read`. */
    readonly envelope: TurnEnvelope;
    /** True opens a turn after the batch; offline subscribers only queue. */
    readonly active: boolean;
    /** Delivery path selected on the subscription. */
    readonly delivery: DeliveryMode;
    /** Stable dedupe key for the sink's queue. */
    readonly dedupeKey: string;
}
/** What the sink reports for one delivery. */
export interface TurnDeliveryReceipt {
    /** True when the message is queued or was already queued under the dedupe key. */
    readonly accepted: boolean;
    /** Queue event id, when the sink allocated one. */
    readonly eventId?: string;
    /** True when the subscriber had no live Agent and the message waits for a load or pre-step. */
    readonly queued?: boolean;
    /** True when the sink suppressed a repeated dedupe key instead of adding a new event. */
    readonly duplicate?: boolean;
    /** Failure reason when accepted is false. */
    readonly reason?: string;
}
/** Queue face the engine delivers through; the Host wires this to DaybreakSentinel. */
export interface TurnDeliverySink {
    /**
     * Queue one turn message for a subscriber.
     * @param delivery - message, envelope, active flag, and dedupe key.
     * @returns acceptance and queue facts.
     */
    deliver(delivery: TurnDelivery): Promise<TurnDeliveryReceipt>;
}
/** One `turn/end` boundary reported by the Host's Session listener. */
export interface TurnEndInput {
    /** Source Session that closed the turn. */
    readonly sourceSessionId: string;
    /** Closed turn number. */
    readonly turn: number;
    /** Seq of the `turn/end` event. */
    readonly seq: number;
    /** Reason carried by the event; the reader may refine it. */
    readonly reason?: TurnEndReason;
}
/** Result of one subscription's handling of one boundary. */
export interface TurnDeliveryOutcome {
    /** Subscription that handled the boundary. */
    readonly subscriptionId: string;
    /** Source Session id. */
    readonly sourceSessionId: string;
    /** Turn number. */
    readonly turn: number;
    /** Messages accepted by the sink. */
    readonly delivered: number;
    /** Messages the sink reported as already queued. */
    readonly duplicates: number;
    /** True when the boundary advanced the cursor without a message. */
    readonly skipped: boolean;
    /** Failure or skip explanation. */
    readonly detail?: string;
}
/** One watcher view for a source session. */
export interface TurnWatcherView {
    readonly subscriptionId: string;
    readonly groupId: string;
    readonly subscriberSessionId: string;
    readonly sourceSessionId: string;
    readonly cursor: TurnCursor;
    readonly enabled: boolean;
    readonly wake: boolean;
}
/** Selector for {@link TurnSubscriptions.unsubscribe}. */
export interface TurnUnsubscribeSelector {
    /** Remove this subscription entirely, or only the named sources from it. */
    readonly subscriptionId?: string;
    /** Remove these source sessions from every subscription of the subscriber. */
    readonly sources?: readonly string[];
}
/** What one unsubscribe call changed. */
export interface TurnUnsubscribeResult {
    /** Subscription ids removed entirely. */
    readonly removedSubscriptionIds: readonly string[];
    /** Sources removed from a subscription that survives. */
    readonly removedSources: readonly {
        readonly subscriptionId: string;
        readonly sourceSessionId: string;
    }[];
}
/** Options one engine reads. */
export interface TurnSubscriptionOptions {
    /** Durable record persistence. */
    readonly store: TurnSubscriptionStore;
    /** Live-or-cold turn reader. */
    readonly reader: TurnSubscriptionReader;
    /** DaybreakSentinel queue sink. */
    readonly sink: TurnDeliverySink;
    /**
     * Group-boundary check for one subscriber/source pair.
     * @param subscriberSessionId - receiving session.
     * @param sourceSessionId - watched session.
     * @returns true when both still share a session group.
     */
    readonly sameGroup: (subscriberSessionId: string, sourceSessionId: string) => boolean;
    /**
     * The caller's current group id.
     * @param sessionId - session to resolve.
     * @returns its group id, or undefined when ungrouped.
     */
    readonly groupIdOf: (sessionId: string) => string | undefined;
    /**
     * Optional title resolver. Offline sources resolve through persistence.
     * @param sessionId - session whose title is desired.
     * @returns its title, or undefined.
     */
    readonly titleOf?: (sessionId: string) => string | undefined | Promise<string | undefined>;
    /** Clock; defaults to `Date.now`. */
    readonly now?: () => number;
    /** Maximum sources one subscriber subscription may watch; defaults to 64. */
    readonly maxSourcesPerSubscription?: number;
    /** Diagnostics sink for reader, sink, and persistence failures. */
    readonly onError?: (message: string, details?: Readonly<Record<string, unknown>>) => void;
}
/** One session log event the extraction helper reads. */
export interface TurnLogEvent {
    /** Session event type, such as `turn/start` or `assistant/message`. */
    readonly type: string;
    /** Committed log seq. */
    readonly seq: number;
    /** Event body. */
    readonly data: unknown;
}
/** Address of one closed turn inside a source log. */
export interface ExtractTurnOptions {
    /** Source Session id, used to make message ids globally unique. */
    readonly sourceSessionId: string;
    /** Closed turn number. */
    readonly turn: number;
    /** Seq of that turn's `turn/end` event. */
    readonly endSeq: number;
}
/**
 * Resolve one closed turn's visible transcript from a Session log.
 *
 * The window starts after the previous `turn/end` and ends at this turn's
 * `turn/end`, so the user message that opened the turn is included even though
 * it precedes `turn/start`. Every `user/message` and `assistant/message` in the
 * window contributes one labelled block. System prompt fragments (instructions,
 * runtime context, skill catalog, and prompt updates) are excluded; empty
 * messages and tool-call-only steps are omitted. The whole transcript is one
 * `TurnMessage`, so a subscriber receives one message per turn.
 * @param events - contiguous Session log events, ascending by seq.
 * @param options - source id, turn number, and the turn's `turn/end` seq.
 * @returns the closed turn, or undefined when the boundary is absent.
 */
export declare function extractCompletedTurn(events: readonly TurnLogEvent[], options: ExtractTurnOptions): CompletedTurn | undefined;
/**
 * Group-scoped turn subscription engine.
 *
 * All mutations are serialized, so two `turn/end` events for one source cannot
 * interleave their cursor updates. Different subscribers to the same source
 * each advance their own record.
 */
export declare class TurnSubscriptions {
    private readonly options;
    private readonly records;
    private chain;
    private readonly maxSources;
    /** @param options - store, reader, sink, group checks, titles, and limits. */
    constructor(options: TurnSubscriptionOptions);
    /** Every subscription owned by one subscriber, in creation order. */
    list(subscriberSessionId: string): readonly TurnSubscriptionRecord[];
    /** Every subscriber watching one source; read-only and never throws for an ungrouped source. */
    watchers(sourceSessionId: string): readonly TurnWatcherView[];
    /**
     * Add sources to the subscriber's single subscription, creating it when absent.
     *
     * A source already present keeps its cursor. Sources are validated against the
     * subscriber's current group and resolved through the reader for an initial
     * cursor; an offline source is valid when the group mapping still names it.
     * @param subscriberSessionId - receiving session.
     * @param sourceSessionIds - one or more source sessions, distinct from the subscriber.
     * @param options - wake policy for new and existing sources.
     * @returns the persisted subscription.
     */
    subscribe(subscriberSessionId: string, sourceSessionIds: readonly string[], options?: {
        readonly wake?: boolean;
        readonly delivery?: DeliveryMode;
    }): Promise<TurnSubscriptionRecord>;
    /**
     * Create one additional named subscription for the same turn-message event.
     *
     * Unlike {@link subscribe}, this never reuses an existing record: every call
     * creates an independent source set, delivery path, and cursor collection.
     * @param subscriberSessionId - receiving session.
     * @param draft - name, source sessions, wake policy, and delivery path.
     * @returns the persisted subscription.
     */
    createSubscription(subscriberSessionId: string, draft: TurnSubscriptionDraft): Promise<TurnSubscriptionRecord>;
    /**
     * Change one named subscription's name, sources, wake policy, or delivery path.
     * @param subscriberSessionId - owning session.
     * @param subscriptionId - subscription identity.
     * @param patch - fields to change.
     * @returns the persisted subscription.
     */
    updateSubscription(subscriberSessionId: string, subscriptionId: string, patch: TurnSubscriptionPatch): Promise<TurnSubscriptionRecord>;
    /**
     * Pause or resume one subscription. A disabled subscription keeps its cursors.
     * @param subscriberSessionId - owning session.
     * @param subscriptionId - subscription identity.
     * @param enabled - false pauses; true resumes.
     * @returns the persisted subscription.
     */
    setEnabled(subscriberSessionId: string, subscriptionId: string, enabled: boolean): Promise<TurnSubscriptionRecord>;
    /**
     * Remove one subscription, selected sources, or every subscription of a caller.
     * @param subscriberSessionId - owning session.
     * @param selector - subscription id and/or source ids; empty removes every subscription.
     * @returns the identities removed.
     */
    unsubscribe(subscriberSessionId: string, selector?: TurnUnsubscribeSelector): Promise<TurnUnsubscribeResult>;
    /**
     * Handle one closed source turn.
     *
     * Each enabled subscription watching the source reads the turn through the
     * reader and delivers its transcript as one message through the sink. The
     * cursor advances only after that message is accepted or already queued. A
     * repeated boundary, a disabled subscription, a group break, and a turn
     * without visible text never deliver twice.
     * @param input - source session, turn, and `turn/end` seq.
     * @returns one outcome per affected subscription.
     */
    onTurnEnd(input: TurnEndInput): Promise<readonly TurnDeliveryOutcome[]>;
    /** Serialize one mutation or delivery chain. */
    private exclusive;
    /** Read the initial cursor for one source without turning an offline read into a failure. */
    private readCursor;
    /** Resolve one source title without failing the delivery. */
    private title;
    /** Persist a record before publishing it in memory. */
    private persist;
    /** Remove a record durably, then in memory. */
    private remove;
    /** Advance one source cursor after a handled boundary. */
    private advance;
    /** Resolve one subscription owned by the caller or raise a stable refusal. */
    private requireOwned;
    private unknownSubscription;
    private now;
    private report;
}
//# sourceMappingURL=turn-subscriptions.d.ts.map