/**
 * ElyH session groups: ownerless global collections of sessions, the
 * membership boundary every session tool and targeted definition uses.
 *
 * A group has no owner or administrator. Any board action may manage any
 * group; a session belongs to at most one group and may be moved between them.
 * Existing persisted documents may still carry an `ownerSessionId`; it is
 * ignored on read and never written again.
 *
 * @module @trisetide/daybreak-sentinel/groups
 */
import type { DaybreakSentinelStore } from './state.ts';
import type { GroupOption, GroupPickerSnapshot, GroupSnapshot, SessionGroup } from './types.ts';
/** Validate one group name. */
export declare function normalizeGroupName(value: unknown): string;
/** Group operations backed by the gate document. */
export declare class GroupService {
    private readonly store;
    /** @param store - the shared gate document. */
    constructor(store: DaybreakSentinelStore);
    /** Every group the session belongs to (at most one). */
    forSession(sessionId: string): readonly SessionGroup[];
    /** One session's group id, when grouped. */
    groupIdOf(sessionId: string): string | undefined;
    /** Resolve one group or fail with a stable refusal. */
    requireGroup(id: string): SessionGroup;
    /** Whether both sessions share one group; self always passes. */
    sameGroup(left: string, right: string): boolean;
    /**
     * Assert a cross-session target is inside the caller's group.
     * @param caller - initiating session.
     * @param target - target session.
     * @throws `TARGET_OUT_OF_GROUP` when the target is outside; ungrouped callers may only target themselves.
     */
    assertSameGroup(caller: string, target: string): void;
    /**
     * Every group name that may be joined from the new-conversation picker.
     * Only identity and display name leave the Host; members stay scoped.
     */
    options(): readonly GroupOption[];
    /** Picker payload for one session: every joinable group plus its current membership. */
    picker(sessionId: string): GroupPickerSnapshot;
    /** Snapshot for the management page: every global group and its members. */
    snapshotFor(_sessionId: string): GroupSnapshot;
    /** Snapshot used by the management page; includes every group. */
    private snapshot;
    /**
     * Create one global group and join the caller to it. A caller already in
     * another group is moved out of it, preserving the one-group invariant.
     */
    create(sessionId: string, name: string): Promise<SessionGroup>;
    /** Rename one group. Every board caller may rename any group. */
    rename(_actorSessionId: string, groupId: string, name: string): Promise<SessionGroup>;
    /** Add one member, moving it out of any previous group and into the target group. */
    addMember(_actorSessionId: string, groupId: string, targetSessionId: string): Promise<SessionGroup>;
    /** Remove one member from a group; the session becomes ungrouped. */
    removeMember(_actorSessionId: string, groupId: string, targetSessionId: string): Promise<void>;
    /** Delete one group; every member becomes ungrouped and keeps its own data. */
    deleteGroup(_actorSessionId: string, groupId: string): Promise<void>;
    /**
     * Move the caller's own session directly into a group, or clear its
     * membership. Joined groups need no ownership: any existing group is
     * joinable, and switching straight between groups needs no intermediate
     * ungrouped state.
     * @param sessionId - the session changing its own membership.
     * @param groupId - target group identity, or null to leave every group.
     * @throws `GROUP_UNKNOWN` when the target group does not exist.
     */
    assignSelf(sessionId: string, groupId: string | null): Promise<void>;
}
//# sourceMappingURL=groups.d.ts.map