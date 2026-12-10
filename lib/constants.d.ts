/**
 * Runtime constants shared by the Host and the browser half.
 *
 * @module @trisetide/daybreak-sentinel/constants
 */
/** Reserved parameter value selecting every session that exists now. */
export declare const PARAM_ALL_CURRENT = "*";
/** Reserved parameter value selecting sessions created after the subscription. */
export declare const PARAM_ALL_FUTURE = "+";
/** Kind written into the owner queue when a timer fires; it is not subscribable. */
export declare const TIMER_EVENT_KIND = "agent.timer";
/** Kind written into the owner queue when an absence watcher fires; it is not subscribable. */
export declare const ABSENCE_EVENT_KIND = "agent.absence";
/** Source identity of timer injections in the event log. */
export declare const TIMER_SOURCE = "daybreak-sentinel.timer";
/** Source identity of absence injections in the event log. */
export declare const ABSENCE_SOURCE = "daybreak-sentinel.absence";
/** Source identity of generated custom events. */
export declare const RULE_SOURCE = "daybreak-sentinel.rules";
/** Kind written into a target queue for one cross-session direct message. */
export declare const SESSION_MESSAGE_KIND = "agent.session.message";
/** Source identity of cross-session direct messages. */
export declare const SESSION_MESSAGE_SOURCE = "daybreak-sentinel.session";
/** Message-source section carrying one cross-session envelope as JSON. */
export declare const SESSION_ENVELOPE_SECTION = "daybreak-sentinel-session-envelope";
/** Kind written into a subscriber queue for one completed source turn message. */
export declare const TURN_MESSAGE_KIND = "agent.turn.message";
/** Source identity of turn subscription deliveries. */
export declare const TURN_MESSAGE_SOURCE = "daybreak-sentinel.turn";
/** Message-source section carrying one turn envelope as JSON. */
export declare const TURN_ENVELOPE_SECTION = "daybreak-sentinel-turn-envelope";
/** Kind prefix of a generated custom event; the suffix is the sanitized rule id. */
export declare const RULE_KIND_PREFIX = "agent.script.";
/** Minimum interval a `seconds` timer may declare. */
export declare const MIN_TIMER_SECONDS = 1;
/** Maximum interval a `seconds` timer may declare. */
export declare const MAX_TIMER_SECONDS = 86400;
/** Every internal event a rule may trigger on. */
export declare const INTERNAL_EVENT_NAMES: readonly ["session/event", "tool/call", "tool/result", "turn/start", "turn/end", "job/registered", "job/settled", "subagent/start", "subagent/end"];
//# sourceMappingURL=constants.d.ts.map