import { attentionFor } from './site-visit-attention.js';
import type { AttentionInput } from './site-visit-attention.js';
import { purposeFor, servesStep } from './visit-steps.js';

const visit: AttentionInput = {
  status: 'confirmed',
  timezone: 'Asia/Colombo',
  technicianId: 'lead',
  helperIds: ['helper'],
  confirmedStartsAt: '2027-01-10T03:30:00.000Z',
  confirmedEndsAt: '2027-01-10T05:30:00.000Z',
};
const before = Date.parse('2027-01-09T00:00:00.000Z');

describe('attentionFor', () => {
  it('has nothing to say about a sound booking', () => {
    expect(attentionFor(visit, [], before)).toEqual([]);
  });

  it('flags a lead or helper on leave that day', () => {
    const leave = [
      { technicianId: 'helper', startsOn: '2027-01-10', endsOn: '2027-01-11' },
    ];
    expect(attentionFor(visit, leave, before)).toEqual(['on_leave']);
  });

  it('flags someone whose access was removed', () => {
    expect(attentionFor(visit, [], before, ['lead'])).toEqual(['removed']);
  });

  it('asks for the outcome from the next morning', () => {
    const evening = Date.parse('2027-01-10T17:00:00.000Z');
    const morning = Date.parse('2027-01-11T00:30:00.000Z');
    expect(attentionFor(visit, [], evening)).toEqual([]);
    expect(attentionFor(visit, [], morning)).toEqual(['outcome_due']);
  });

  it('leaves finished and cancelled visits alone', () => {
    for (const status of ['completed', 'cancelled']) {
      expect(attentionFor({ ...visit, status }, [], Date.now())).toEqual([]);
    }
  });
});

describe('visit steps', () => {
  it('gives office-only steps no visit', () => {
    expect(purposeFor('system_design')).toBeNull();
    expect(purposeFor('permits_and_approvals')).toBeNull();
    expect(purposeFor('equipment_delivery')).toBe('delivery');
  });

  it('lets a delivery visit carry the installation', () => {
    const combined = { purpose: 'delivery', includesInstallation: true };
    expect(servesStep(combined, 'equipment_delivery')).toBe(true);
    expect(servesStep(combined, 'installation_work')).toBe(true);
    expect(servesStep(combined, 'commissioning')).toBe(false);
  });
});
