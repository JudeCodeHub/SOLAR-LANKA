/** Estimator boundary: grid-connected, no-backup scenarios that are individually sourced. */

export enum ConnectionScheme {
  NET_METERING = 'net_metering',
  NET_ACCOUNTING = 'net_accounting',
  NET_PLUS = 'net_plus',
  NET_PLUS_PLUS = 'net_plus_plus',
}

export interface SupportedScenario {
  identifier: string;
  scheme: ConnectionScheme;
  systemType: string;
  backupRequired: boolean;
  excessExportCashPayment: boolean;
  sourceUrl: string;
  sourceReviewedOn: string;
}

export const GRID_NET_METERING: SupportedScenario = {
  identifier: 'grid_net_metering_no_backup',
  scheme: ConnectionScheme.NET_METERING,
  systemType: 'on_grid',
  backupRequired: false,
  excessExportCashPayment: false,
  sourceUrl: 'https://www.pucsl.gov.lk/rooftop-solar-pv-connection-schemes/',
  sourceReviewedOn: '2026-09-28',
};

// Rates follow the PUCSL feed-in tariff decision effective 2026-08-25, not the stale schemes page.
export const GRID_NET_ACCOUNTING: SupportedScenario = {
  identifier: 'grid_net_accounting_no_backup',
  scheme: ConnectionScheme.NET_ACCOUNTING,
  systemType: 'on_grid',
  backupRequired: false,
  excessExportCashPayment: true,
  sourceUrl: 'https://www.pucsl.gov.lk/rooftop-solar-pv-connection-schemes/',
  sourceReviewedOn: '2026-10-04',
};

export const GRID_NET_PLUS: SupportedScenario = {
  identifier: 'grid_net_plus_no_backup',
  scheme: ConnectionScheme.NET_PLUS,
  systemType: 'on_grid',
  backupRequired: false,
  excessExportCashPayment: true,
  sourceUrl: 'https://www.pucsl.gov.lk/rooftop-solar-pv-connection-schemes/',
  sourceReviewedOn: '2026-10-04',
};

export const SUPPORTED_SCENARIOS: Readonly<
  Record<ConnectionScheme, SupportedScenario>
> = {
  [ConnectionScheme.NET_METERING]: GRID_NET_METERING,
  [ConnectionScheme.NET_ACCOUNTING]: GRID_NET_ACCOUNTING,
  [ConnectionScheme.NET_PLUS]: GRID_NET_PLUS,
  // Net plus plus is a power-plant arrangement this household estimator does not model.
  [ConnectionScheme.NET_PLUS_PLUS]: undefined as unknown as SupportedScenario,
};

/** Fail closed for all other schemes, system types, and unknown backup needs. */
export function requireSupportedScenario(params: {
  scheme: ConnectionScheme;
  systemType: string;
  backupRequired: boolean | null | undefined;
}): SupportedScenario {
  const scenario = SUPPORTED_SCENARIOS[params.scheme];
  if (
    !scenario ||
    params.systemType !== scenario.systemType ||
    params.backupRequired !== false
  ) {
    throw new Error('Connection scenario is not supported yet');
  }
  return scenario;
}
