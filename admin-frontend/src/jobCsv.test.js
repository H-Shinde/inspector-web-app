import { csvToJobs, jobCsvHeaders } from './jobCsv';

test('imports exactly the job columns in their requested order', () => {
    const header = jobCsvHeaders.join(',');
    const row = 'OLD-42,On-site M&E,"First Bank, Inc.",Example,Alex,11/18/2026,alex@example.com,"$1,250.50"';
    expect(csvToJobs(`${header}\n${row}`)).toEqual([{
        externalReference: 'OLD-42', appraisalType: 'Machinery & Equipment (M&E)', reportFormat: 'Onsite',
        clientCompany: 'First Bank, Inc.', businessName: 'Example', clientName: 'Alex',
        date: '11/18/2026', clientEmail: 'alex@example.com', bidAmount: '1250.50',
    }]);
    expect(() => csvToJobs(`${header.replace('Client,Business Name', 'Business Name,Client')}\n${row}`)).toThrow('listed order');
});

test('imports jobs from the example workbook headers and skips its example rows', () => {
    const csv = [
        'Item #,Report,Client,Focus,Representative,Date,Comments,Bid,Accepted,Client Email,"City, State, Zip"',
        '0,,SAMPLE,BLANK,INTENTIONALLY BLANK,,,,0,,',
        'Job Ref#,Report Type,Client Name,Business Name,Client Representative Name,Date Bid Generated,Days to Completion & Inspector,Total Bid,Was Bid Accepted?,,',
        '2702001,Calculation of Value,First Bank,Example Co,Alex,1/1/2027,Example note,"$1,250.50",TRUE,alex@example.com,"Buffalo, NY, 14201"',
    ];
    expect(csvToJobs(csv.join('\n'))).toEqual([{
        externalReference: '2702001', appraisalType: 'Calculation Valuation', reportFormat: '',
        clientCompany: 'First Bank', businessName: 'Example Co', clientName: 'Alex',
        date: '1/1/2027', clientEmail: 'alex@example.com', bidAmount: '1250.50',
    }]);
    expect(() => csvToJobs(csv.slice(0, 3).join('\n'))).toThrow('Add at least one job row');
    expect(() => csvToJobs([...csv.slice(0, 3), csv[3].replace('Calculation of Value', 'Unknown')].join('\n'))).toThrow('Row 4');
});
