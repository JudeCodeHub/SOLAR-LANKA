/** Account lifecycle contract used by the verified synchronisation handler. */
export enum ProviderAccountState {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DELETED = 'deleted',
}

export interface AccountAccessState {
  providerState: ProviderAccountState;
  locallySuspended: boolean;
}

export function accessAllowed(state: AccountAccessState): boolean {
  return (
    state.providerState === ProviderAccountState.ACTIVE &&
    !state.locallySuspended
  );
}

/** Apply an already verified, ordered event without clearing local restrictions. */
export function applyProviderState(
  current: AccountAccessState,
  incoming: ProviderAccountState,
): AccountAccessState {
  if (current.providerState === ProviderAccountState.DELETED) return current;
  return { ...current, providerState: incoming };
}
