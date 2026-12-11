import { Inngest } from 'inngest';

/** Ported from the FastAPI backend's `app/services/inngest_workflow.py`. */
export function createInngestClient(config: {
  environment: string;
  eventKey?: string;
  signingKey?: string;
}): Inngest {
  return new Inngest({
    id: 'solarlanka',
    isDev: config.environment !== 'production',
    eventKey: config.eventKey,
    signingKey: config.signingKey,
  });
}
