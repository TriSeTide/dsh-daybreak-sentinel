/**
 * Isolated execution of a rule script.
 *
 * A rule script is an async function body whose return value is the condition
 * and whose throw means "do not fire". Execution happens in a worker thread
 * with a heap ceiling and a hard wall-clock budget; inside the worker the
 * script sees one frozen `context` value and the language built-ins only.
 * Node's `vm` is used as a language sandbox, not as the security boundary: the
 * worker process boundary, the memory limit, and the termination timeout are
 * what contain a failing script.
 *
 * @module @trisetide/daybreak-sentinel/script-runner
 */
import type { RuleScript } from './types.ts';
/** Default wall-clock budget of one script. */
export declare const DEFAULT_SCRIPT_TIMEOUT_MS = 1500;
/** Default worker heap ceiling. */
export declare const DEFAULT_SCRIPT_MEMORY_MB = 16;
/** Largest accepted script source. */
export declare const MAX_SCRIPT_BYTES = 65536;
/** Outcome of one isolated script run. */
export type ScriptResult = {
    readonly ok: true;
    readonly value: unknown;
} | {
    readonly ok: false;
    readonly error: string;
};
/**
 * Run one rule script against a frozen trigger context.
 * @param script - script body and limits.
 * @param context - trigger context exposed as the function argument.
 * @returns the script result, or its failure.
 * @throws DaybreakSentinelError `RULE_INVALID` when the script exceeds the source ceiling.
 */
export declare function runRuleScript(script: RuleScript, context: unknown): Promise<ScriptResult>;
//# sourceMappingURL=script-runner.d.ts.map