import defaults from '../../backend/bids/tier_rate_defaults.json';
export const tierTables = defaults;
export const tierPricingVersions = ['tiers-v1', 'tiers-v2', 'desktop-tiers-v1'];
export function tierRate(table, tier, count, tables = tierTables) {
    return Number(tables[table][Math.min(5, Math.max(1, Number(tier) || 1)) - 1][Math.min(4, Math.max(0, Math.ceil((Number(count) || 0) / 10) - 1))]);
}
export function tierSubtotals(values) {
    const count = Number(values.totalInspectedItems) || 0;
    const other = Number(values.totalNonInspectedItems) || 0;
    const inspectionTier = values.reportFormat === 'Desktop' ? values.tier : (values.inspectionTier || values.tier);
    const appraisalTier = values.reportFormat === 'Desktop' ? values.tier : (values.appraisalTier || values.tier);
    const nonAppraisalRate = values.reportFormat === 'Desktop' ? tierRate('appraisal', appraisalTier, other, values.tierRates || tierTables) : (Number(values.nonAppraisalRate) || 0);
    const inspectionRate = values.reportFormat === 'Desktop' ? 0 : tierRate('inspection', inspectionTier, count, values.tierRates || tierTables);
    const nonAppraisedInspectionRate = values.reportFormat === 'Desktop' ? 0 : tierRate('nonAppraisedInspection', inspectionTier, other, values.tierRates || tierTables);
    const appraisalRate = tierRate('appraisal', appraisalTier, count, values.tierRates || tierTables);
    const total = values.calculationVersion === 'tiers-v2'
        ? (nonAppraisedInspectionRate > 0 ? nonAppraisedInspectionRate : inspectionRate) * count
        : inspectionRate * count + nonAppraisedInspectionRate * other;
    return {
        nonAppraisalRate,
        inspectionRate,
        appraisalRate,
        nonAppraisedInspectionRate,
        total,
        totalAppraisal: appraisalRate * count + nonAppraisalRate * other,
    };
}
