import { summarise } from './installation-summary.js';

const step = (position: number, status: string) => ({
  id: `m${position}`,
  position,
  kind: `step_${position}`,
  status,
});
const event = (
  milestoneId: string,
  from: string,
  to: string,
  extra: Record<string, unknown> = {},
) => ({
  milestoneId,
  fromStatus: from,
  toStatus: to,
  reason: null,
  delayUntil: null,
  nextAction: null,
  createdAt: '2026-12-01T00:00:00Z',
  ...extra,
});

describe('summarise', () => {
  it('reports a job with no step started as not started', () => {
    expect(
      summarise([step(1, 'pending'), step(2, 'pending')], []),
    ).toMatchObject({
      status: 'not_started',
      currentKind: 'step_1',
      completedMilestones: 0,
      totalMilestones: 2,
      delay: null,
    });
  });

  it('points at the first unfinished step', () => {
    expect(
      summarise([step(2, 'pending'), step(1, 'completed')], []),
    ).toMatchObject({ status: 'in_progress', currentKind: 'step_2' });
  });

  it('is delayed while the current step has a reported delay', () => {
    const delayed = event('m1', 'in_progress', 'in_progress', {
      reason: 'Rain',
      delayUntil: '2027-01-05T00:00:00Z',
    });
    expect(summarise([step(1, 'in_progress')], [delayed])).toMatchObject({
      status: 'delayed',
      delay: { reason: 'Rain', delayUntil: '2027-01-05T00:00:00Z' },
    });
  });

  it('forgets a delay once work moves on', () => {
    const delayed = event('m1', 'pending', 'pending', { reason: 'Rain' });
    const started = event('m1', 'pending', 'in_progress', {
      createdAt: '2026-12-02T00:00:00Z',
    });
    expect(
      summarise([step(1, 'in_progress')], [delayed, started]),
    ).toMatchObject({ status: 'in_progress', delay: null });
  });

  it('is completed when every step is', () => {
    expect(summarise([step(1, 'completed')], [])).toMatchObject({
      status: 'completed',
      currentKind: null,
    });
  });
});
