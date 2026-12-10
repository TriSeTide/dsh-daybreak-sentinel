/**
 * Host entry of Elysium/Daybreak-Sentinel: mount the context-event service, its time
 * engine, its merged custom-event rule engine, and their model tools. The
 * browser half is declared by `dsh.client`; the Conversation views talk to the
 * `daybreakSentinel` Remote namespace served here.
 *
 * The gate is independent of Relentless-Sword and of its tool editing mode. It
 * registers no health surface and has no global enable flag. Providers publish
 * the generic envelope (origin/params/content/causation); the gate owns
 * subscription, queueing, TTL, dedupe, backpressure, injection, timers, and the
 * custom-event rules.
 *
 * Native DSH Schedule is not imported, mounted, or intercepted.
 *
 * @module @trisetide/daybreak-sentinel
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { type HostConfig } from './service.ts';
/** Cordis plugin name used by loader diagnostics. */
export declare const name = "daybreak-sentinel";
/** Prerequisite services of the Host row. */
export declare const inject: string[];
/** Where the gate document lives, how delivery is bounded, and how wakes and engines batch. */
export interface Config {
    /** Absolute directory holding the gate document. */
    stateDir: string;
    /** Default age ceiling for an undelivered context event. */
    contextTtlMs?: number;
    /** Default per-event size ceiling. */
    contextMaxBytes?: number;
    /** Default undelivered events retained per session. */
    contextQueueDepth?: number;
    /** Maximum events merged into one snapshot. */
    snapshotMaxEvents?: number;
    /** Maximum bytes of one merged snapshot. */
    snapshotMaxBytes?: number;
    /** Quiet window after the first active event, in milliseconds. */
    batchMs?: number;
    /** Total postponement ceiling from the first active event, in milliseconds. */
    maxWaitMs?: number;
    /** Scheduler wake interval for timers, absence, and time rules. */
    tickMs?: number;
    /** Timer instances one session may own. */
    maxTimersPerSession?: number;
    /** Timer presets in the shared library. */
    maxPresets?: number;
    /** Absence watchers one session may own. */
    maxAbsencesPerSession?: number;
    /** Custom-event rules one session may own. */
    maxRulesPerSession?: number;
    /** Hostnames an HTTP-poll rule may reach; empty denies every URL. */
    ruleHttpAllowedHosts?: string[];
    /** HTTP-poll request timeout. */
    ruleHttpTimeoutMs?: number;
    /** Largest HTTP-poll response body. */
    ruleHttpMaxBytes?: number;
}
/** Validation and defaults for {@link Config}. */
export declare const Config: z<Config>;
/**
 * Mount the Host, register the model tools, and wait for its document and engines.
 * @param ctx - host context carrying `agents` and optionally `tools`.
 * @param config - state directory, delivery limits, batching, and engine limits.
 * @throws when the state directory is unusable.
 */
export declare function apply(ctx: Context, config: Config): Promise<void>;
/**
 * Apply the documented defaults to a config the loader supplied.
 * @param config - validated or partial configuration.
 * @returns the resolved Host configuration.
 */
export declare function resolveConfig(config: Config): HostConfig;
export { DaybreakSentinel } from './service.ts';
export { RELAY_SECTION, RELAY_SOURCE } from './context-bus.ts';
export type { ContextAgent, ContextBusOptions, DirectEventInput } from './context-bus.ts';
export { TimeEngine, nextAfter, firstDue, resolveSchedule } from './time-engine.ts';
export { RuleEngine, ruleKind } from './rules.ts';
export { buildDaybreakSentinelTools, TOOL_NAME_ZH } from './tools.ts';
export type * from './types.ts';
//# sourceMappingURL=index.d.ts.map