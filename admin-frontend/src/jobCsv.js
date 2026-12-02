import { CALCULATION_VALUATION, reportChoices, reportFields } from './appraisalTypes';
import { parseCsv } from './Itemcsv';

export const jobCsvHeaders = ['Reference #', 'Appraisal Type', 'Client', 'Business Name', 'Client Name', 'Date', 'Client Email', 'Total Bid'];
const fields = ['externalReference', 'appraisalType', 'clientCompany', 'businessName', 'clientName', 'date', 'clientEmail', 'bidAmount'];
const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const exampleHeaders = ['Item #', 'Report', 'Client', 'Focus', 'Representative', 'Date', 'Client Email', 'Bid'];
const exampleRows = [
    ['0', '', 'SAMPLE', 'BLANK', 'INTENTIONALLY BLANK', '', '', '', '0'],
    ['Job Ref#', 'Report Type', 'Client Name', 'Business Name', 'Client Representative Name', 'Date Bid Generated', 'Days to Completion & Inspector', 'Total Bid', 'Was Bid Accepted?'],
];
const appraisalTypes = new Map(reportChoices.map((choice) => [normalize(choice), reportFields(choice)]));
for (const [name, appraisalType] of [
    ['Business Valuation (BV)', 'Business Valuation (BV)'], ['BV', 'Business Valuation (BV)'],
    ['Calculation Valuation', CALCULATION_VALUATION], ['Machinery and Equipment', 'Machinery & Equipment (M&E)'],
    ['Machinery & Equipment (M&E)', 'Machinery & Equipment (M&E)'], ['M&E', 'Machinery & Equipment (M&E)'],
]) {
    appraisalTypes.set(normalize(name), { appraisalType, reportFormat: '' });
}

export function csvToJobs(text) {
    const [header, ...rows] = parseCsv(text);
    if (!header || !rows.length) throw new Error('Include the column headers and at least one job row.');
    const labels = header.map(normalize);
    const standard = labels.length === jobCsvHeaders.length && jobCsvHeaders.every((label, index) => normalize(label) === labels[index]);
    const exampleColumns = exampleHeaders.map((label) => labels.indexOf(normalize(label)));
    if (!standard && exampleColumns.some((index) => index === -1)) {
        throw new Error('Use the standard Jobs CSV columns in the listed order or export the example workbook as CSV.');
    }
    const columns = standard ? fields.map((_, index) => index) : exampleColumns;
    const jobRows = rows.map((cells, index) => ({ cells, rowNumber: index + 2 }))
        .filter(({ cells }) => standard || !exampleRows.some((example) =>
            example.every((value, index) => value === (cells[index] ?? '').trim())
            && cells.slice(example.length).every((value) => !value.trim())));
    if (!jobRows.length) throw new Error('Add at least one job row before uploading the CSV.');
    if (jobRows.length > 200) throw new Error('Upload up to 200 jobs at a time.');
    return jobRows.map(({ cells, rowNumber }) => {
        if (standard && cells.length !== fields.length) throw new Error(`Row ${rowNumber}: Expected eight columns.`);
        const job = Object.fromEntries(fields.map((field, index) => [field, (cells[columns[index]] ?? '').trim()]));
        const appraisal = appraisalTypes.get(normalize(job.appraisalType));
        if (!appraisal) throw new Error(`Row ${rowNumber}: Enter a valid appraisal type.`);
        const amount = job.bidAmount.replace(/^\$\s*/, '');
        if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(amount)) {
            throw new Error(`Row ${rowNumber}: Enter a valid nonnegative Total Bid.`);
        }
        return { ...job, ...appraisal, bidAmount: amount.replaceAll(',', '') };
    });
}
