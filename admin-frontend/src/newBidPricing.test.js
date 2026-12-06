import { calculateConfiguredTotal } from './bidCalculation';
import { newBidSubtotals, usesNewBidTiers } from './newBidPricing';

const values = { tier: '5', totalInspectedItems: '10', totalNonInspectedItems: '2', inspectionRate: '10', appraisalRate: '20', nonAppraisalRate: '3' };
test.each([
    ['Business Valuation (BV)', ''],
    ['Calculation Valuation', ''],
    ['', ''],
])('does not use tier prices for %s / %s', (appraisalType, reportFormat) => {
    const bid = { ...values, appraisalType, reportFormat };
    expect(usesNewBidTiers(bid)).toBe(false);
    expect(newBidSubtotals(bid)).toEqual({ total: reportFormat === 'Desktop' ? 0 : 100, totalAppraisal: 206 });
    expect(newBidSubtotals({ ...bid, tier: '1' })).toEqual(newBidSubtotals(bid));
});
test('On-site M&E uses the selected tier for appraisal and inspection charges', () => {
    const bid = { ...values, appraisalType: 'Machinery & Equipment (M&E)', reportFormat: 'Onsite' };
    expect(usesNewBidTiers(bid)).toBe(true);
    expect(newBidSubtotals(bid).total).toBe(50);
    expect(newBidSubtotals(bid).totalAppraisal).toBe(96);
    expect(calculateConfiguredTotal({ ...bid, calculationVersion: 'tiers-v2' })).toBe('146.00');
    expect(calculateConfiguredTotal({ ...bid, calculationVersion: 'tiers-v1' })).toBe('606.00');
    expect(newBidSubtotals({ ...bid, tier: '1' }).totalAppraisal).toBe(56);
});

test('On-site M&E falls back to the regular inspection rate when the flat rate is zero', () => {
    const tables = { appraisal: [[20]], inspection: [[10]], nonAppraisedInspection: [[0]] };
    const bid = { ...values, tier: 1, appraisalType: 'Machinery & Equipment (M&E)', reportFormat: 'Onsite', tierRates: tables };
    expect(newBidSubtotals(bid)).toMatchObject({ total: 100, totalAppraisal: 206 });
    expect(calculateConfiguredTotal({ ...bid, calculationVersion: 'tiers-v2' })).toBe('306.00');
});

test('Desktop M&E uses Settings appraisal tiers for both groups, without inspection fees', () => {
    const tables = { appraisal: Array.from({ length: 5 }, () => [1, 12.25, 7.5, 4, 5]), inspection: Array.from({ length: 5 }, () => [99,99,99,99,99]), nonAppraisedInspection: Array.from({ length: 5 }, () => [99,99,99,99,99]) };
    const bid = { ...values, appraisalType: 'Machinery & Equipment (M&E)', reportFormat: 'Desktop', tier: '2', totalInspectedItems: 11, totalNonInspectedItems: 21, tierRates: tables };
    expect(usesNewBidTiers(bid)).toBe(true);
    expect(newBidSubtotals(bid)).toMatchObject({ appraisalRate: 12.25, nonAppraisalRate: 7.5, total: 0, totalAppraisal: 292.25 });
    expect(calculateConfiguredTotal({ ...bid, calculationVersion: 'desktop-tiers-v1' })).toBe('292.25');
});
