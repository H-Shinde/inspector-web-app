import { calculateConfiguredTotal, calculationTypes, defaultCalculationRules } from './bidCalculation';
const base = { appraisalType: calculationTypes[2], reportFormat: 'Desktop', calculationVersion: 'desktop-tiers-v1', tier: 1, totalInspectedItems: 10, totalNonInspectedItems: 0 };
test.each([
    [{}, '50.00'],
    [{ orderlyLiquidationValue: true }, '52.50'],
    [{ forcedLiquidationValue: true }, '51.00'],
    [{ orderlyLiquidationValue: true, forcedLiquidationValue: true }, '53.50'],
])('Desktop price respects selected OLV and FLV: %j', (selected, expected) => {
    expect(calculateConfiguredTotal({ ...base, ...selected })).toBe(expected);
});
test('Settings percentages and cent rounding match backend totals', () => {
    const rules = JSON.parse(JSON.stringify(defaultCalculationRules));
    rules[calculationTypes[2]].forEach(term => {
        if (term.field === 'orderlyLiquidationValue') term.multiplier = '7.25';
        if (term.field === 'forcedLiquidationValue') term.multiplier = '3.50';
    });
    expect(calculateConfiguredTotal({ ...base, totalInspectedItems: 1, orderlyLiquidationValue: true, forcedLiquidationValue: true, calculationRules: rules })).toBe('5.54');
});
