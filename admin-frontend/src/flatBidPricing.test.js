import { calculateConfiguredTotal, calculationTypes } from './bidCalculation';
test.each(calculationTypes.slice(0, 2))('%s ignores hidden M&E fields', appraisalType => {
    expect(calculateConfiguredTotal({ appraisalType, calculationVersion: 'flat-v1', bidAmount: '1000', rush: true, rushFee: '100', pdfOnly: true, discount: '25', inspectionRate: '999', appraisalRate: '999', totalInspectedItems: 50, totalNonInspectedItems: 40, orderlyLiquidationValue: true, forcedLiquidationValue: true })).toBe('1075.00');
});
