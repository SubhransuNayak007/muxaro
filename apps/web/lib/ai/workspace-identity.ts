const LOCAL_ACTOR_SLOT = 'muxaro_local_workspace_actor_v1';

/**
 * Gives the browser-local Copilot store a stable owner without pretending that
 * every installation is the same user. Server-authenticated identities should
 * still be supplied by the server; this value is intentionally local-only.
 */
export function getLocalWorkspaceActorId(): string {
  if (typeof window === 'undefined') return 'local:ssr';

  try {
    const existing = window.localStorage.getItem(LOCAL_ACTOR_SLOT)?.trim();
    if (existing) return existing;

    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    const actorId = `local:${id}`;
    window.localStorage.setItem(LOCAL_ACTOR_SLOT, actorId);
    return actorId;
  } catch {
    return 'local:ephemeral';
  }
}
