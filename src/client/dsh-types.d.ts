/**
 * Loads the DSH client type augmentations this plugin's source relies on.
 *
 * `@deepseek-ai/dsh-client-ui-session` merges the branded `sessionId: SessionId`
 * into `SessionStandardProps` (which fixes `SessionIdOf`) and registers the
 * `useSessions` provide hook used by the conversation header slot props. The
 * upstream monorepo gets these merges from one repository-wide client program;
 * a standalone package must import the augmenting module explicitly.
 *
 * This file carries types only: it is erased from the emitted host/lib output
 * and never enters the browser bundle.
 */
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
