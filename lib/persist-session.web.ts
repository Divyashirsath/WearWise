/**
 * Web counterpart to `./persist-session`.
 *
 * The browser's own localStorage already persists the session, so there is
 * nothing to install. Importing the native shim here instead drags in
 * `expo-sqlite/web/worker.ts`, which Metro cannot resolve as a worker chunk and
 * which fails the whole web build with "Worker chunk not found".
 */
export const sessionBacking = 'localStorage';
