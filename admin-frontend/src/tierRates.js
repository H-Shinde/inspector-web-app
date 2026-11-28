import defaults from '../../backend/bids/tier_rate_defaults.json';
export const tierTables = defaults;
export function tierRate(table, tier, count, tables = tierTables) {
    return Number(tables[table][Math.min(5, Math.max(1, Number(tier) || 1)) - 1][Math.min(4, Math.max(0, Math.ceil((Number(count) || 0) / 10) - 1))]);
}
export function tierSubtotals(values) {
    const count = Number(values.totalInspectedItems) || 0;
    const other = Number(values.totalNonInspectedItems) || 0;
    const inspectionTier = values.reportFormat === 'Desktop' ? values.tier : (values.inspectionTier || values.tier);
    const appraisalTier = values.reportFormat === 'Desktop' ? values.tier : (values.appraisalTier || values.tier);
    const nonAppraisalRate = values.reportFormat === 'Desktop' ? tierRate('appraisal', appraisalTier, other, values.tierRates || tierTables) : (Number(values.nonAppraisalRate) || 0);
    return {
        nonAppraisalRate,
        inspectionRate: values.reportFormat === 'Desktop' ? 0 : tierRate('inspection', inspectionTier, count, values.tierRates || tierTables),
        appraisalRate: tierRate('appraisal', appraisalTier, count, values.tierRates || tierTables),
        nonAppraisedInspectionRate: tierRate('nonAppraisedInspection', inspectionTier, other, values.tierRates || tierTables),
        total: values.reportFormat === 'Desktop' ? 0 : tierRate('inspection', inspectionTier, count, values.tierRates || tierTables) * count + tierRate('nonAppraisedInspection', inspectionTier, other, values.tierRates || tierTables) * other,
        totalAppraisal: tierRate('appraisal', appraisalTier, count, values.tierRates || tierTables) * count + nonAppraisalRate * other,
    };
}
