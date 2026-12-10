/**
 * Stable refusal codes of the daybreak sentinel.
 *
 * The Remote layer prefixes each code with `daybreakSentinel/`, so the browser half
 * can tell a stale render (an unregistered kind) from a real failure.
 *
 * @module @trisetide/daybreak-sentinel/errors
 */
/** One refusal with its code and optional JSON details. */
export class DaybreakSentinelError extends Error {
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
        this.name = 'DaybreakSentinelError';
    }
}
/**
 * Render one caught value for a diagnostic message.
 * @param error - the caught value.
 * @returns its message, or its string form.
 */
export function describeError(error) {
    return error instanceof Error ? error.message : String(error);
}
//# sourceMappingURL=errors.js.map