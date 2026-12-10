/**
 * Session tools merged from Session-Communication: group-scoped listing,
 * history reading, direct messaging, and Session creation with the same
 * basics as the human new-conversation flow.
 *
 * @module @trisetide/daybreak-sentinel/session-tools
 */
import type { Context } from '@deepseek-ai/cordis';
import type { DaybreakSentinelStore } from './state.ts';
import type { GroupService } from './groups.ts';
import type { DeliveryMode, SessionCreateResult, SessionInfo, SessionMessage, SessionMessageEnvelope, SessionSendResult } from './types.ts';
/** One Session create request accepted by the tool. */
export interface SessionCreateSpec {
    readonly group?: string;
    readonly preset?: string;
    readonly workspace?: string;
    readonly cwd?: string;
    readonly title?: string;
    readonly provider?: string;
    readonly model?: string;
    readonly reasoningEffort?: string;
    /** Optional first message handed directly to the new Session; omitted creates it empty. */
    readonly initialMessage?: string;
    /** Delivery path for the initial message; omitted means direct. */
    readonly delivery?: DeliveryMode;
}
/** One cross-session message handed to the direct delivery sink. */
export interface SessionDeliveryRequest {
    readonly targetSessionId: string;
    readonly envelope: SessionMessageEnvelope;
    readonly text: string;
}
/** Delivery accounting for one direct message. */
export interface SessionDeliveryReceipt {
    /** True when the selected path accepted the message. */
    readonly delivered: true;
}
/** Optional composition seams; the Host service always supplies `deliver`. */
export interface SessionToolsOptions {
    /** Deliver one cross-session message through the selected path. */
    readonly deliver?: (request: SessionDeliveryRequest, delivery: DeliveryMode) => Promise<SessionDeliveryReceipt>;
}
/** Session tools for one Host. */
export declare class SessionTools {
    private readonly ctx;
    private readonly store;
    private readonly groups;
    private readonly options;
    /**
     * @param ctx - Host context carrying Session, title, workspace, LLM, and Agent services.
     * @param store - gate document for group membership.
     * @param groups - group access checks.
     * @param options - queue-backed delivery seam.
     */
    constructor(ctx: Context, store: DaybreakSentinelStore, groups: GroupService, options?: SessionToolsOptions);
    private controller;
    /** Read an optional Host service without failing when this deployment omits it. */
    private service;
    /** List the caller's group members; an ungrouped caller sees only itself. */
    list(callerSessionId: string, signal: AbortSignal): Promise<readonly SessionInfo[]>;
    /** Read one visible history page inside the group boundary. */
    read(callerSessionId: string, targetSessionId: string, maxMessages: number, signal: AbortSignal): Promise<{
        readonly sessionId: string;
        readonly title?: string;
        readonly messages: readonly SessionMessage[];
        readonly hasMore: boolean;
    }>;
    /**
     * Directly deliver one cross-session message into one or more group members.
     *
     * Every target is resolved or loaded on demand; failures are returned per
     * target and never become an offline queue entry. No send renames a target;
     * a blank target title stays blank. A first message roots its conversation at
     * its own messageId, while a reply inherits the stored root.
     * @param callerSessionId - sending session.
     * @param targets - target session ids.
     * @param text - message body.
     * @param signal - caller cancellation.
     * @param replyTo - optional `messageId` this message answers.
     * @returns one receipt per unique target.
     */
    send(callerSessionId: string, targets: readonly string[], text: string, signal: AbortSignal, replyTo?: string, delivery?: DeliveryMode): Promise<readonly SessionSendResult[]>;
    /** Hand one message to the direct sink, or refuse in a reduced composition. */
    private deliver;
    /** Create one Session with the caller's group and the requested basics. */
    create(callerSessionId: string, spec: SessionCreateSpec, signal: AbortSignal): Promise<SessionCreateResult>;
    /** Enforce the group boundary for one session target. */
    private authorize;
    /** Resolve one summary with its title and group metadata. */
    private info;
    /** Read one session's projected title without failing the caller. */
    private titleOf;
}
//# sourceMappingURL=session-tools.d.ts.map