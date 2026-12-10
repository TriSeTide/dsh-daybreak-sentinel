/**
 * Read-only projection of one ownerless session group into the board wire
 * model. Pure over the evidence the Host supplies: Session events, the gate
 * store definitions and subscriptions, and a small catalog of known sessions.
 *
 * @module @trisetide/daybreak-sentinel/group-board
 */
import type { EventLogEntry, AbsenceTimer, EventRule, ResolvedContextKind, RuleSubscriptionRecord, SessionGroup, TimerInstance } from './types.ts';
import type { GroupBoardCandidates, GroupBoardColumn, GroupBoardColumnPage, GroupBoardEntryDetail, GroupBoardFlow } from './group-board-types.ts';
/** Newest visible entries retained in one column snapshot. */
export declare const BOARD_ENTRY_LIMIT = 100;
/** Session events read for one column snapshot. */
export declare const BOARD_EVENT_WINDOW = 10000;
/** Session events read for one older page or detail rebuild. */
export declare const BOARD_PAGE_EVENT_WINDOW = 1000;
/** One durable Session event reduced to the needs of the projection. */
export interface BoardEventRecord {
    readonly seq: number;
    readonly time: number;
    readonly type: string;
    readonly data: unknown;
}
/** Catalog row used by the add-member dialog and by creation-flow matching. */
export interface BoardCatalogSession {
    readonly sessionId: string;
    readonly title?: string;
    readonly cwd?: string;
    readonly running: boolean;
    readonly blank: boolean;
    readonly updatedAt: number;
    readonly createdBySessionId?: string;
}
/** Host seams the board projection reads. */
export interface GroupBoardDeps {
    readonly groups: () => readonly SessionGroup[];
    readonly group: (id: string) => SessionGroup | undefined;
    readonly readEvents: (sessionId: string, maxMessages: number, signal: AbortSignal, throughSeq?: number) => Promise<{
        readonly records: readonly BoardEventRecord[];
        readonly hasMore: boolean;
    }>;
    readonly sessionCreatedBy: (sessionId: string) => string | undefined;
    readonly titleOf: (sessionId: string) => Promise<string | undefined>;
    readonly runningOf: (sessionId: string) => boolean;
    readonly timers: () => readonly TimerInstance[];
    readonly absences: () => readonly AbsenceTimer[];
    readonly rules: () => readonly EventRule[];
    readonly contextKinds: () => readonly ResolvedContextKind[];
    readonly isSubscribed: (sessionId: string, kind: string) => boolean;
    readonly queueBacklog: (sessionId: string) => number;
    readonly ruleSubscriptions: (sessionId: string) => readonly RuleSubscriptionRecord[];
    readonly turnSubscriptions: (sessionId: string) => readonly {
        readonly id: string;
        readonly name?: string;
        readonly enabled: boolean;
        readonly delivery?: 'direct' | 'queue';
        readonly wake: boolean;
        readonly sources: readonly {
            readonly sessionId: string;
        }[];
    }[];
    readonly eventLog: (sessionId: string) => readonly EventLogEntry[];
    readonly catalog: () => Promise<readonly BoardCatalogSession[]>;
}
/** Projection result before the service adds revision and server clock. */
export interface GroupBoardBuild {
    readonly groups: readonly {
        readonly id: string;
        readonly name: string;
    }[];
    readonly group?: SessionGroup;
    readonly columns: readonly GroupBoardColumn[];
    readonly flows: readonly GroupBoardFlow[];
}
/** Read-only board projection over one Host. */
export declare class GroupBoard {
    private readonly deps;
    /** @param deps - Session, definition, subscription, and catalog seams. */
    constructor(deps: GroupBoardDeps);
    /**
     * Build one board snapshot.
     * @param groupId - selected group; omitted selects the first group by creation order.
     * @param signal - caller cancellation.
     * @returns groups, columns, and entry-to-entry flows.
     */
    snapshot(groupId: string | undefined, signal: AbortSignal): Promise<GroupBoardBuild>;
    /** Candidate sessions outside one group, with their current group metadata. */
    candidates(groupId: string): Promise<GroupBoardCandidates>;
    /**
     * Re-read one entry full detail.
     * @param groupId - group being read.
     * @param sessionId - member column that owns the entry.
     * @param entryId - entry identity.
     * @param signal - caller cancellation.
     */
    entryDetail(groupId: string, sessionId: string, entryId: string, signal: AbortSignal): Promise<GroupBoardEntryDetail>;
    /**
     * Read one older page of a single column.
     * @param groupId - group being read.
     * @param sessionId - member column.
     * @param before - exclusive older cursor (the seq of the oldest loaded entry).
     * @param signal - caller cancellation.
     */
    columnPage(groupId: string, sessionId: string, before: string | undefined, signal: AbortSignal): Promise<GroupBoardColumnPage>;
    /** Build every member column without definitions or flows. */
    private buildColumns;
    /** Project visible entries from one Session ordered events. */
    private projectEvents;
    /** Resolve a relay context kind to the board's time/trigger/system family. */
    private entryKind;
    /** Project one visible tool call, or nothing for a generic tool. */
    private projectToolCall;
    /** Add definition-create and event-created rows plus their flows. */
    private addDefinitions;
    /** Add session-send, turn, and session-create edges between visible entries. */
    private addInteractionFlows;
    /** Session that created one member, when the store knows it. */
    private createdBy;
    /** Convert one assembled column to the wire shape. */
    private toColumn;
    /** Cached titles are filled by the async snapshot pass before conversion. */
    private readonly titleCache;
    /** Fill the asynchronous title cache for one group. */
    private loadTitles;
    /** Build the bottom definitions, trigger summary, and context backlog. */
    private bottom;
    /** Latest consumed inbound trigger, falling back to a transcript input. */
    private lastTrigger;
    private toSessionInfo;
    private requireGroup;
}
//# sourceMappingURL=group-board.d.ts.map