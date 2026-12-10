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
import { randomUUID } from 'node:crypto';
import { describeError } from "./errors.js";
/** One refusal the engine raises for an invalid subscription operation. */
export class TurnSubscriptionError extends Error {
    code;
    details;
    /**
     * @param code - stable refusal code.
     * @param message - human-readable explanation.
     * @param details - JSON-serializable context for the caller.
     */
    constructor(code, message, details) {
        super(message);
        this.code = code;
        this.details = details;
        this.name = 'TurnSubscriptionError';
    }
}
const DEFAULT_MAX_SOURCES = 64;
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
export function extractCompletedTurn(events, options) {
    const ordered = [...events].sort((left, right) => left.seq - right.seq);
    const end = ordered.find(event => event.seq === options.endSeq && event.type === 'turn/end')
        ?? ordered.findLast(event => event.type === 'turn/end'
            && event.seq <= options.endSeq
            && turnOf(event) === options.turn);
    if (end === undefined)
        return undefined;
    const start = ordered.findLast(event => event.type === 'turn/start'
        && event.seq < end.seq
        && turnOf(event) === options.turn);
    if (start === undefined)
        return undefined;
    const previousEnd = ordered.findLast(event => event.type === 'turn/end' && event.seq < start.seq);
    const floor = previousEnd?.seq ?? -1;
    const blocks = [];
    for (const event of ordered) {
        if (event.seq <= floor || event.seq >= end.seq)
            continue;
        if (event.type !== 'user/message' && event.type !== 'assistant/message')
            continue;
        if (event.type === 'user/message' && isSystemContextMessage(event.data))
            continue;
        const text = messageText(event.data);
        if (text === '')
            continue;
        blocks.push(event.type === 'assistant/message' ? `[assistant]\n${text}` : `[${userSource(event.data)}]\n${text}`);
    }
    const text = blocks.join('\n\n');
    const messages = text === ''
        ? []
        : [{
                messageId: `${options.sourceSessionId}:turn:${String(options.turn)}:end:${String(end.seq)}`,
                seq: end.seq,
                text,
                role: 'turn',
            }];
    return {
        turn: options.turn,
        startSeq: start.seq,
        endSeq: end.seq,
        reason: turnReason(end.data),
        messages,
    };
}
/**
 * Group-scoped turn subscription engine.
 *
 * All mutations are serialized, so two `turn/end` events for one source cannot
 * interleave their cursor updates. Different subscribers to the same source
 * each advance their own record.
 */
export class TurnSubscriptions {
    options;
    records = new Map();
    chain = Promise.resolve();
    maxSources;
    /** @param options - store, reader, sink, group checks, titles, and limits. */
    constructor(options) {
        this.options = options;
        this.maxSources = options.maxSourcesPerSubscription ?? DEFAULT_MAX_SOURCES;
        if (!Number.isInteger(this.maxSources) || this.maxSources <= 0) {
            throw new TurnSubscriptionError('TURN_INVALID', 'maxSourcesPerSubscription must be a positive integer');
        }
        for (const record of options.store.list())
            this.records.set(record.id, copyRecord(record));
    }
    /** Every subscription owned by one subscriber, in creation order. */
    list(subscriberSessionId) {
        return [...this.records.values()]
            .filter(record => record.subscriberSessionId === subscriberSessionId)
            .sort((left, right) => left.createdAt - right.createdAt)
            .map(copyRecord);
    }
    /** Every subscriber watching one source; read-only and never throws for an ungrouped source. */
    watchers(sourceSessionId) {
        const rows = [];
        for (const record of this.records.values()) {
            const source = record.sources.find(entry => entry.sessionId === sourceSessionId);
            if (source === undefined)
                continue;
            // A subscriber that moved groups is not part of this source's audience.
            if (!this.options.sameGroup(record.subscriberSessionId, sourceSessionId))
                continue;
            rows.push({
                subscriptionId: record.id,
                groupId: record.groupId,
                subscriberSessionId: record.subscriberSessionId,
                sourceSessionId,
                cursor: { ...source.cursor },
                enabled: record.enabled,
                wake: record.wake,
            });
        }
        return rows;
    }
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
    async subscribe(subscriberSessionId, sourceSessionIds, options = {}) {
        const sources = normalizeSources(sourceSessionIds, subscriberSessionId);
        return await this.exclusive(async () => {
            const groupId = this.options.groupIdOf(subscriberSessionId);
            if (groupId === undefined) {
                throw new TurnSubscriptionError('TURN_UNGROUPED', 'a turn subscription needs a session group', {
                    subscriberSessionId,
                });
            }
            for (const sourceSessionId of sources) {
                if (!this.options.sameGroup(subscriberSessionId, sourceSessionId)) {
                    throw new TurnSubscriptionError('TURN_OUT_OF_GROUP', `session ${JSON.stringify(sourceSessionId)} is outside the subscriber's session group`, {
                        subscriberSessionId, sourceSessionId,
                    });
                }
            }
            const existing = [...this.records.values()].find(record => record.subscriberSessionId === subscriberSessionId);
            if (existing !== undefined && existing.groupId !== groupId) {
                throw new TurnSubscriptionError('TURN_GROUP_CHANGED', 'the subscriber changed session groups; unsubscribe before subscribing again', {
                    subscriberSessionId, previousGroupId: existing.groupId, groupId,
                });
            }
            const now = this.now();
            const record = existing === undefined
                ? {
                    id: randomUUID(),
                    subscriberSessionId,
                    groupId,
                    sources: [],
                    enabled: true,
                    wake: options.wake ?? true,
                    delivery: options.delivery ?? 'direct',
                    createdAt: now,
                    updatedAt: now,
                }
                : {
                    ...existing,
                    enabled: true,
                    ...(options.wake === undefined ? {} : { wake: options.wake }),
                    ...(options.delivery === undefined ? {} : { delivery: options.delivery }),
                    updatedAt: now,
                };
            const cursors = new Map(record.sources.map(source => [source.sessionId, source.cursor]));
            for (const sourceSessionId of sources) {
                if (!cursors.has(sourceSessionId))
                    cursors.set(sourceSessionId, await this.readCursor(sourceSessionId));
            }
            if (cursors.size > this.maxSources) {
                throw new TurnSubscriptionError('TURN_LIMIT', `a turn subscription may watch at most ${String(this.maxSources)} sources`, {
                    subscriberSessionId, limit: this.maxSources,
                });
            }
            const next = {
                ...record,
                sources: [...cursors].map(([sessionId, cursor]) => ({ sessionId, cursor })),
                updatedAt: now,
            };
            await this.persist(next);
            return copyRecord(next);
        });
    }
    /**
     * Create one additional named subscription for the same turn-message event.
     *
     * Unlike {@link subscribe}, this never reuses an existing record: every call
     * creates an independent source set, delivery path, and cursor collection.
     * @param subscriberSessionId - receiving session.
     * @param draft - name, source sessions, wake policy, and delivery path.
     * @returns the persisted subscription.
     */
    async createSubscription(subscriberSessionId, draft) {
        const sources = normalizeSources(draft.sources, subscriberSessionId);
        const name = normalizeSubscriptionName(draft.name);
        return await this.exclusive(async () => {
            const groupId = this.options.groupIdOf(subscriberSessionId);
            if (groupId === undefined) {
                throw new TurnSubscriptionError('TURN_UNGROUPED', 'a turn subscription needs a session group', {
                    subscriberSessionId,
                });
            }
            for (const sourceSessionId of sources) {
                if (!this.options.sameGroup(subscriberSessionId, sourceSessionId)) {
                    throw new TurnSubscriptionError('TURN_OUT_OF_GROUP', `session ${JSON.stringify(sourceSessionId)} is outside the subscriber's session group`, {
                        subscriberSessionId, sourceSessionId,
                    });
                }
            }
            if (sources.length > this.maxSources) {
                throw new TurnSubscriptionError('TURN_LIMIT', `a turn subscription may watch at most ${String(this.maxSources)} sources`, {
                    subscriberSessionId, limit: this.maxSources,
                });
            }
            const cursors = new Map();
            for (const sourceSessionId of sources)
                cursors.set(sourceSessionId, await this.readCursor(sourceSessionId));
            const now = this.now();
            const record = {
                id: randomUUID(),
                name,
                subscriberSessionId,
                groupId,
                sources: [...cursors].map(([sessionId, cursor]) => ({ sessionId, cursor })),
                enabled: true,
                wake: draft.wake ?? true,
                delivery: draft.delivery ?? 'direct',
                createdAt: now,
                updatedAt: now,
            };
            await this.persist(record);
            return copyRecord(record);
        });
    }
    /**
     * Change one named subscription's name, sources, wake policy, or delivery path.
     * @param subscriberSessionId - owning session.
     * @param subscriptionId - subscription identity.
     * @param patch - fields to change.
     * @returns the persisted subscription.
     */
    async updateSubscription(subscriberSessionId, subscriptionId, patch) {
        return await this.exclusive(async () => {
            const current = this.requireOwned(subscriberSessionId, subscriptionId);
            const groupId = this.options.groupIdOf(subscriberSessionId);
            if (groupId !== current.groupId) {
                throw new TurnSubscriptionError('TURN_GROUP_CHANGED', 'the subscriber changed session groups; unsubscribe before updating', {
                    subscriberSessionId, previousGroupId: current.groupId, groupId,
                });
            }
            const sources = patch.sources === undefined
                ? current.sources.map(source => source.sessionId)
                : normalizeSources(patch.sources, subscriberSessionId);
            for (const sourceSessionId of sources) {
                if (!this.options.sameGroup(subscriberSessionId, sourceSessionId)) {
                    throw new TurnSubscriptionError('TURN_OUT_OF_GROUP', `session ${JSON.stringify(sourceSessionId)} is outside the subscriber's session group`, {
                        subscriberSessionId, sourceSessionId,
                    });
                }
            }
            if (sources.length > this.maxSources) {
                throw new TurnSubscriptionError('TURN_LIMIT', `a turn subscription may watch at most ${String(this.maxSources)} sources`, {
                    subscriberSessionId, limit: this.maxSources,
                });
            }
            const cursors = new Map(current.sources.map(source => [source.sessionId, source.cursor]));
            const kept = new Set(sources);
            for (const sourceSessionId of [...cursors.keys()]) {
                if (!kept.has(sourceSessionId))
                    cursors.delete(sourceSessionId);
            }
            for (const sourceSessionId of sources) {
                if (!cursors.has(sourceSessionId))
                    cursors.set(sourceSessionId, await this.readCursor(sourceSessionId));
            }
            const next = {
                ...current,
                ...(patch.name === undefined ? {} : { name: normalizeSubscriptionName(patch.name) }),
                ...(patch.wake === undefined ? {} : { wake: patch.wake }),
                ...(patch.delivery === undefined ? {} : { delivery: patch.delivery }),
                sources: [...cursors].map(([sessionId, cursor]) => ({ sessionId, cursor })),
                updatedAt: this.now(),
            };
            await this.persist(next);
            return copyRecord(next);
        });
    }
    /**
     * Pause or resume one subscription. A disabled subscription keeps its cursors.
     * @param subscriberSessionId - owning session.
     * @param subscriptionId - subscription identity.
     * @param enabled - false pauses; true resumes.
     * @returns the persisted subscription.
     */
    async setEnabled(subscriberSessionId, subscriptionId, enabled) {
        return await this.exclusive(async () => {
            const record = this.requireOwned(subscriberSessionId, subscriptionId);
            const groupId = this.options.groupIdOf(subscriberSessionId);
            // Pausing a stale subscription must stay possible so a caller can clean
            // up after a group move; resuming it would deliver across a boundary.
            if (enabled && groupId !== record.groupId) {
                throw new TurnSubscriptionError('TURN_GROUP_CHANGED', 'the subscriber changed session groups; unsubscribe before subscribing again', {
                    subscriberSessionId, previousGroupId: record.groupId, groupId,
                });
            }
            const next = { ...record, enabled, updatedAt: this.now() };
            await this.persist(next);
            return copyRecord(next);
        });
    }
    /**
     * Remove one subscription, selected sources, or every subscription of a caller.
     * @param subscriberSessionId - owning session.
     * @param selector - subscription id and/or source ids; empty removes every subscription.
     * @returns the identities removed.
     */
    async unsubscribe(subscriberSessionId, selector = {}) {
        return await this.exclusive(async () => {
            const owned = [...this.records.values()].filter(record => record.subscriberSessionId === subscriberSessionId);
            if (selector.subscriptionId !== undefined && selector.sources === undefined) {
                const record = owned.find(entry => entry.id === selector.subscriptionId);
                if (record === undefined)
                    throw this.unknownSubscription(subscriberSessionId, selector.subscriptionId);
                await this.remove(record.id);
                return { removedSubscriptionIds: [record.id], removedSources: [] };
            }
            const targets = selector.subscriptionId === undefined
                ? owned
                : owned.filter(entry => entry.id === selector.subscriptionId);
            if (selector.subscriptionId !== undefined && targets.length === 0) {
                throw this.unknownSubscription(subscriberSessionId, selector.subscriptionId);
            }
            const requested = selector.sources === undefined ? undefined : new Set(selector.sources);
            const removedSubscriptionIds = [];
            const removedSources = [];
            for (const record of targets) {
                if (requested === undefined) {
                    await this.remove(record.id);
                    removedSubscriptionIds.push(record.id);
                    continue;
                }
                const kept = record.sources.filter((source) => {
                    if (!requested.has(source.sessionId))
                        return true;
                    removedSources.push({ subscriptionId: record.id, sourceSessionId: source.sessionId });
                    return false;
                });
                if (kept.length === 0) {
                    await this.remove(record.id);
                    removedSubscriptionIds.push(record.id);
                    continue;
                }
                await this.persist({ ...record, sources: kept, updatedAt: this.now() });
            }
            return { removedSubscriptionIds, removedSources };
        });
    }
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
    async onTurnEnd(input) {
        if (typeof input.sourceSessionId !== 'string' || input.sourceSessionId === ''
            || !Number.isSafeInteger(input.turn) || input.turn < 0
            || !Number.isSafeInteger(input.seq) || input.seq < 0) {
            throw new TurnSubscriptionError('TURN_INVALID', 'a turn boundary needs a source session id, a non-negative turn, and a non-negative seq');
        }
        return await this.exclusive(async () => {
            const outcomes = [];
            const read = new Map();
            const titles = new Map();
            for (const record of [...this.records.values()]) {
                const index = record.sources.findIndex(source => source.sessionId === input.sourceSessionId);
                if (index < 0)
                    continue;
                const source = record.sources[index];
                if (source === undefined)
                    continue;
                if (!record.enabled) {
                    outcomes.push(outcome(record, input, 0, 0, true, 'subscription is disabled'));
                    continue;
                }
                if (input.turn <= source.cursor.turn || input.seq <= source.cursor.seq) {
                    outcomes.push(outcome(record, input, 0, 0, true, 'boundary already handled'));
                    continue;
                }
                if (!this.options.sameGroup(record.subscriberSessionId, input.sourceSessionId)) {
                    await this.persist({ ...record, enabled: false, updatedAt: this.now() });
                    outcomes.push(outcome(record, input, 0, 0, true, 'subscriber and source no longer share a session group'));
                    continue;
                }
                const cacheKey = `${input.sourceSessionId}\u0000${String(input.turn)}\u0000${String(input.seq)}`;
                let completed = read.get(cacheKey);
                if (!read.has(cacheKey)) {
                    try {
                        completed = await this.options.reader.completedTurn(input.sourceSessionId, input.turn, input.seq);
                    }
                    catch (error) {
                        completed = undefined;
                        this.report(`turn reader failed for ${input.sourceSessionId} turn ${String(input.turn)}: ${describeError(error)}`, {
                            sourceSessionId: input.sourceSessionId, turn: input.turn,
                        });
                    }
                    read.set(cacheKey, completed);
                }
                if (completed === undefined) {
                    outcomes.push(outcome(record, input, 0, 0, false, 'turn could not be read'));
                    continue;
                }
                if (completed.messages.length === 0) {
                    await this.advance(record, input);
                    outcomes.push(outcome(record, input, 0, 0, true, `turn closed as ${completed.reason} without assistant text`));
                    continue;
                }
                if (!titles.has(input.sourceSessionId)) {
                    titles.set(input.sourceSessionId, await this.title(input.sourceSessionId));
                }
                const senderTitle = titles.get(input.sourceSessionId);
                const now = this.now();
                let delivered = 0;
                let duplicates = 0;
                let failure;
                for (const message of completed.messages) {
                    if (message.text.trim() === '')
                        continue;
                    const messageId = message.messageId === '' ? `${input.sourceSessionId}:turn:${String(input.turn)}:seq:${String(message.seq)}` : message.messageId;
                    try {
                        const receipt = await this.options.sink.deliver({
                            subscriberSessionId: record.subscriberSessionId,
                            sourceSessionId: input.sourceSessionId,
                            subscriptionId: record.id,
                            turn: input.turn,
                            endSeq: input.seq,
                            message: { ...message, messageId },
                            envelope: {
                                kind: 'turn',
                                subscriptionId: record.id,
                                senderSessionId: input.sourceSessionId,
                                ...(senderTitle === undefined ? {} : { senderTitle }),
                                targetSessionId: record.subscriberSessionId,
                                messageId,
                                conversationId: record.groupId,
                                turn: input.turn,
                                turnEndSeq: input.seq,
                                reason: completed.reason,
                                createdAt: now,
                            },
                            active: record.wake,
                            delivery: record.delivery ?? 'direct',
                            dedupeKey: `turn:${record.id}:${String(input.turn)}:${String(input.seq)}:${messageId}`,
                        });
                        if (!receipt.accepted) {
                            failure = receipt.reason ?? 'sink refused the turn message';
                            break;
                        }
                        if (receipt.duplicate === true)
                            duplicates += 1;
                        else
                            delivered += 1;
                    }
                    catch (error) {
                        failure = describeError(error);
                        this.report(`turn sink failed for ${record.subscriberSessionId}: ${failure}`, {
                            subscriptionId: record.id, sourceSessionId: input.sourceSessionId, turn: input.turn,
                        });
                        break;
                    }
                }
                if (failure !== undefined) {
                    outcomes.push(outcome(record, input, delivered, duplicates, false, failure));
                    continue;
                }
                await this.advance(record, input);
                outcomes.push(outcome(record, input, delivered, duplicates, false));
            }
            return outcomes;
        });
    }
    /** Serialize one mutation or delivery chain. */
    async exclusive(run) {
        const previous = this.chain;
        let release = () => { };
        this.chain = new Promise((resolve) => { release = resolve; });
        await previous;
        try {
            return await run();
        }
        finally {
            release();
        }
    }
    /** Read the initial cursor for one source without turning an offline read into a failure. */
    async readCursor(sourceSessionId) {
        try {
            const cursor = await this.options.reader.latestCursor(sourceSessionId);
            return normalizeCursor(cursor);
        }
        catch (error) {
            this.report(`turn cursor read failed for ${sourceSessionId}: ${describeError(error)}`, { sourceSessionId });
            return { turn: 0, seq: 0 };
        }
    }
    /** Resolve one source title without failing the delivery. */
    async title(sessionId) {
        try {
            const title = await this.options.titleOf?.(sessionId);
            return title === undefined || title.trim() === '' ? undefined : title;
        }
        catch (error) {
            this.report(`turn title read failed for ${sessionId}: ${describeError(error)}`, { sessionId });
            return undefined;
        }
    }
    /** Persist a record before publishing it in memory. */
    async persist(record) {
        await this.options.store.put(copyRecord(record));
        this.records.set(record.id, copyRecord(record));
    }
    /** Remove a record durably, then in memory. */
    async remove(id) {
        await this.options.store.remove(id);
        this.records.delete(id);
    }
    /** Advance one source cursor after a handled boundary. */
    async advance(record, input) {
        const now = this.now();
        const next = {
            ...record,
            sources: record.sources.map(source => source.sessionId === input.sourceSessionId
                ? { sessionId: source.sessionId, cursor: { turn: input.turn, seq: input.seq } }
                : source),
            updatedAt: now,
        };
        await this.persist(next);
    }
    /** Resolve one subscription owned by the caller or raise a stable refusal. */
    requireOwned(subscriberSessionId, subscriptionId) {
        const record = this.records.get(subscriptionId);
        if (record === undefined || record.subscriberSessionId !== subscriberSessionId) {
            throw this.unknownSubscription(subscriberSessionId, subscriptionId);
        }
        return record;
    }
    unknownSubscription(subscriberSessionId, subscriptionId) {
        return new TurnSubscriptionError('TURN_UNKNOWN', `turn subscription ${JSON.stringify(subscriptionId)} does not belong to session ${JSON.stringify(subscriberSessionId)}`, {
            subscriberSessionId, subscriptionId,
        });
    }
    now() {
        return this.options.now?.() ?? Date.now();
    }
    report(message, details) {
        this.options.onError?.(message, details);
    }
}
/** Build one delivery outcome row. */
function outcome(record, input, delivered, duplicates, skipped, detail) {
    return {
        subscriptionId: record.id,
        sourceSessionId: input.sourceSessionId,
        turn: input.turn,
        delivered,
        duplicates,
        skipped,
        ...(detail === undefined ? {} : { detail }),
    };
}
/** Validate one operator-facing subscription name. */
function normalizeSubscriptionName(value) {
    if (typeof value !== 'string' || value.trim() === '') {
        throw new TurnSubscriptionError('TURN_INVALID', 'a turn subscription name must be a non-empty string');
    }
    return value.trim();
}
/** Validate and deduplicate requested sources. */
function normalizeSources(sourceSessionIds, subscriberSessionId) {
    if (!Array.isArray(sourceSessionIds) || sourceSessionIds.length === 0) {
        throw new TurnSubscriptionError('TURN_INVALID', 'turn_subscribe needs at least one source session');
    }
    const unique = [];
    for (const value of sourceSessionIds) {
        if (typeof value !== 'string' || value.trim() === '') {
            throw new TurnSubscriptionError('TURN_INVALID', 'every source session id must be a non-empty string');
        }
        const sessionId = value.trim();
        if (sessionId === subscriberSessionId) {
            throw new TurnSubscriptionError('TURN_INVALID', 'a session cannot subscribe to its own turns', { subscriberSessionId });
        }
        if (!unique.includes(sessionId))
            unique.push(sessionId);
    }
    return unique;
}
/** Normalize one reader cursor. */
function normalizeCursor(cursor) {
    if (cursor === undefined)
        return { turn: 0, seq: 0 };
    if (!Number.isSafeInteger(cursor.turn) || cursor.turn < 0
        || !Number.isSafeInteger(cursor.seq) || cursor.seq < 0) {
        throw new TurnSubscriptionError('TURN_READ_FAILED', 'a turn cursor must contain non-negative integers');
    }
    return { turn: cursor.turn, seq: cursor.seq };
}
/** Detached copy of one persisted record. */
function copyRecord(record) {
    return {
        ...record,
        sources: record.sources.map(source => ({ sessionId: source.sessionId, cursor: { ...source.cursor } })),
    };
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/** Turn number carried by one `turn/start` or `turn/end` body. */
function turnOf(event) {
    if (!isRecord(event.data))
        return undefined;
    const turn = event.data['turn'];
    return typeof turn === 'number' && Number.isSafeInteger(turn) ? turn : undefined;
}
/** Reason carried by one `turn/end` body. */
function turnReason(data) {
    if (!isRecord(data))
        return 'other';
    const reason = data['reason'];
    if (!isRecord(reason))
        return 'other';
    const kind = reason['kind'];
    return kind === 'completed' || kind === 'aborted' || kind === 'error'
        || kind === 'blocked' || kind === 'forked'
        ? kind
        : 'other';
}
/** `user/message` sources that carry system prompt text and are not turn input. */
const SYSTEM_CONTEXT_SOURCES = new Set([
    'agent-instructions',
    'runtime-context',
    'time-context',
    'skill-catalog',
    'system-prompt',
    'elysia-prompt-change',
    'workspace',
]);
/** Whether one `user/message` body is a system prompt fragment. */
function isSystemContextMessage(data) {
    if (!isRecord(data))
        return false;
    const message = isRecord(data['message']) ? data['message'] : data;
    if (!isRecord(message['source']))
        return false;
    const kind = message['source']['kind'];
    return typeof kind === 'string' && SYSTEM_CONTEXT_SOURCES.has(kind);
}
/** Label one user message by its source channel. */
function userSource(data) {
    if (!isRecord(data))
        return 'user';
    const message = isRecord(data['message']) ? data['message'] : data;
    if (!isRecord(message['source']))
        return 'user';
    const kind = message['source']['kind'];
    return typeof kind === 'string' && kind !== 'user' ? `user:${kind}` : 'user';
}
/** Join the text blocks of one message body. */
function messageText(data) {
    if (!isRecord(data))
        return '';
    // A live Session event carries `{turn, step, message: {content}}`; some
    // reduced fixtures expose `content` directly. Accept both shapes.
    const message = isRecord(data['message']) ? data['message'] : data;
    const content = message['content'];
    if (!Array.isArray(content))
        return '';
    const parts = [];
    for (const block of content) {
        if (!isRecord(block) || block['type'] !== 'text' || typeof block['text'] !== 'string')
            continue;
        const text = block['text'].trim();
        if (text !== '')
            parts.push(text);
    }
    return parts.join('\n').trim();
}
//# sourceMappingURL=turn-subscriptions.js.map