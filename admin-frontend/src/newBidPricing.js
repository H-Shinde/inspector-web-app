import { tierSubtotals } from './tierRates';

export const usesNewBidTiers = (values) => values.appraisalType === 'Machinery & Equipment (M&E)' && ['Onsite', 'Desktop'].includes(values.reportFormat);
export const newBidPricingVersion = (values) => usesNewBidTiers(values)
    ? (values.reportFormat === 'Desktop' ? 'desktop-tiers-v1' : 'tiers-v2')
    : 'flat-v1';

export function newBidSubtotals(values) {
    if (usesNewBidTiers(values)) return tierSubtotals({ ...values, calculationVersion: newBidPricingVersion(values) });
    const flatInspectionRate = Number(values.nonAppraisedInspectionRate) || 0;
    const inspectionRate = flatInspectionRate > 0 ? flatInspectionRate : (Number(values.inspectionRate) || 0);
    return {
        total: values.reportFormat === 'Desktop' ? 0 : inspectionRate * (Number(values.totalInspectedItems) || 0),
        totalAppraisal: (Number(values.appraisalRate) || 0) * (Number(values.totalInspectedItems) || 0)
            + (Number(values.nonAppraisalRate) || 0) * (Number(values.totalNonInspectedItems) || 0),
    };
}
