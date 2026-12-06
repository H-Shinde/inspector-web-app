import { clientBidFields } from './bidFields';

export const bidSections = [
    ['Client Information', clientBidFields],
    ['Appraisal', [
        ['appraisalType', 'Appraisal Type', 'appraisalType'], ['reportFormat', 'Report Format'],
        ['referenceNumber', 'Reference Number'], ['status', 'Status', 'status'],
    ]],
    ['Business', [
        ['businessName', 'Business Name'], ['propertyType', 'Type of Property'],
        ['businessAddress', 'Business Address'], ['city', 'City'], ['state', 'State'], ['zipCode', 'Zip'],
        ['name', 'Contact Name'], ['subjectContactEmail', 'Contact Email', 'email'],
        ['subjectContactPhone', 'Contact Phone', 'tel'],
    ]],
    ['Appraisal Details', [
        ['date', 'Request Date', 'date'], ['valueType', 'Value Type'], ['valueDate', 'Value Date', 'date'],
        ['intendedUse', 'Intended Use'], ['intendedUser', 'Intended User'],
        ['completionDays', 'Completion Days', 'number'], ['rush', 'Rush', 'checkbox'],
    ]],
    ['Asset Valuation', [
        ['fmvContinuedUse', 'FMV in Continued Use', 'checkbox'],
        ['fairMarketValueRemoved', 'Fair Market Value Removed', 'checkbox'],
        ['orderlyLiquidationValue', 'Orderly Liquidation Value', 'checkbox'],
        ['forcedLiquidationValue', 'Forced Liquidation Value', 'checkbox'],
        ['other', 'Other', 'checkbox'], ['additionalLocations', 'Additional Locations', 'number'],
    ]],
    ['Appraisal Rates', [
        ['tier', 'Tier', 'tier'],
        ['totalInspectedItems', '# of Inspected Items', 'number'],
        ['totalNonInspectedItems', '# of Non Inspected Items', 'number'],
        ['appraisalRate', 'Appraisal Rate', 'number'],
        ['nonAppraisalRate', 'Non-Inspected Appraisal Rate', 'number'],
    ]],
    ['Inspection Fees', [
        ['inspectionRate', 'Inspection Rate', 'number'],
        ['nonAppraisedInspectionRate', 'Flat Value Inspection Rate', 'number'],
        ['meNote', 'M&E Note', 'textarea'],
    ]],
    ['Pricing', [
        ['consolidationFee', 'Consolidation Fee', 'checkbox'],
        ['total', 'Inspection Total', 'subtotal'], ['totalAppraisal', 'Appraisal Total', 'subtotal'],
        ['rush', 'Rush', 'checkbox'], ['rushFee', 'Rush Fee', 'number'],
        ['pdfOnly', 'PDF Only/ No hard copy', 'checkbox'], ['discount', 'PDF Discount', 'number'],
        ['totalBid', 'Total Bid', 'total'],
    ]],
];

const machineryFields = new Set([
    'appraisalType', 'reportFormat', 'referenceNumber', 'status',
    'propertyType', 'businessName', 'businessAddress', 'city', 'state', 'zipCode', 'clientZipCode',
    'name', 'subjectContactEmail', 'subjectContactPhone',
    ...bidSections.filter(([title]) => ['Asset Valuation', 'Inspection Fees', 'Appraisal Rates', 'Pricing'].includes(title)).flatMap(([, fields]) => fields.map(([field]) => field)),
    'rush', 'pdfOnly', 'discount', 'rushDiscount',
    'valueDate', 'clientCompany', 'clientName', 'clientEmail', 'valueType', 'bidAmount', 'completionDays', 'date',
]);

export function getBidSections(appraisalType, reportFormat) {
    if (appraisalType === 'Business Valuation (BV)' || appraisalType === 'Calculation Valuation') {
        const rateLabel = appraisalType === 'Calculation Valuation' ? 'CV Rate' : 'BV Rate';
        return bidSections.map(([title, fields]) => [title, title === 'Pricing'
            ? [['bidAmount', rateLabel, 'number'], ...fields.flatMap((entry) => entry[0] === 'discount'
                ? [entry, ['additionalCharges', 'Additional Charges', 'number']]
                : [entry])]
            : fields]);
    }
    const sections = appraisalType === 'Machinery & Equipment (M&E)' ? bidSections.map(([title, fields]) => [title,
        [...fields.filter(([field]) => machineryFields.has(field))]
            .map(([field, label, type]) => [field, field === 'bidAmount' ? 'M&E Bid' : field === 'city' ? 'Business City' : field === 'discount' ? 'PDF Discount' : label, type]),
    ]).filter(([, fields]) => fields.length) : bidSections;
    if (appraisalType === 'Machinery & Equipment (M&E)' && reportFormat === 'Onsite') {
        return sections.map(([title, fields]) => [title, title === 'Inspection Fees'
            ? [['inspectionTier', 'Inspection tier', 'tier'], ...fields]
            : fields.map(entry => entry[0] === 'tier' ? ['appraisalTier', 'Appraisal tier', 'tier'] : entry)]);
    }
    return appraisalType === 'Machinery & Equipment (M&E)' && reportFormat === 'Desktop'
        ? sections.filter(([title]) => title !== 'Inspection Fees') : sections;
}


export function getNewBidSections(appraisalType, reportFormat) {
    const sections = getBidSections(appraisalType, reportFormat);
    if (!['Business Valuation (BV)', 'Calculation Valuation'].includes(appraisalType)) return sections;
    return sections.filter(([title]) => !['Asset Valuation', 'Inspection Fees', 'Appraisal Rates'].includes(title))
        .map(([title, fields]) => [title, title === 'Pricing'
            ? fields.filter(([field]) => !['total', 'totalAppraisal'].includes(field))
            : fields]);
}
