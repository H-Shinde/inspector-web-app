import { tierRate, tierSubtotals } from './tierRates';

test('all Settings cells match the supplied tables and their quantity brackets', () => {
    for (let tier = 1; tier <= 5; tier++) {
        for (let column = 0; column < 5; column++) {
            for (const count of [column * 10 + 1, (column + 1) * 10]) {
                expect(tierRate('inspection', tier, count)).toBe(tier * 10 + column);
                expect(tierRate('nonAppraisedInspection', tier, count)).toBe(tier + column);
                expect(tierRate('appraisal', tier, count)).toBe(tier + 4 + column);
            }
        }
        const values = { tier, totalInspectedItems: 11, totalNonInspectedItems: 21, nonAppraisalRate: 7, reportFormat: 'Onsite' };
        expect(tierSubtotals(values)).toMatchObject({ inspectionRate: tier * 10 + 1, nonAppraisedInspectionRate: tier + 2, appraisalRate: tier + 5, total: (tier * 10 + 1) * 11 + (tier + 2) * 21 });
        expect(tierSubtotals({ ...values, reportFormat: 'Desktop' })).toMatchObject({ total: 0, appraisalRate: tier + 5, nonAppraisalRate: tier + 6, totalAppraisal: (tier + 5) * 11 + (tier + 6) * 21 });
    }
});


test('Onsite inspection and appraisal selections affect only their own subtotals', () => {
    const bid = { reportFormat: 'Onsite', inspectionTier: 2, appraisalTier: 4, totalInspectedItems: 11, totalNonInspectedItems: 21, nonAppraisalRate: 3 };
    expect(tierSubtotals(bid)).toMatchObject({ inspectionRate: 21, nonAppraisedInspectionRate: 4, appraisalRate: 9, total: 315, totalAppraisal: 162 });
    expect(tierSubtotals({ ...bid, inspectionTier: 5 })).toMatchObject({ total: 708, totalAppraisal: 162, appraisalRate: 9 });
    expect(tierSubtotals({ ...bid, appraisalTier: 1 })).toMatchObject({ total: 315, totalAppraisal: 129, inspectionRate: 21 });
});
