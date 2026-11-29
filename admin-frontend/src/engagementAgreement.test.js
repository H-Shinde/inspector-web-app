import fs from 'fs';
import { calculationTerms } from './bidCalculation';
import path from 'path';
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import { agreementValues, generateEngagementAgreement, MACHINERY_EQUIPMENT, machineryAgreementValues } from './engagementAgreement';

const bid = {
    referenceNumber: 'BID-000021', businessName: 'Example Business', name: 'Avery Wilson',
    intendedUser: 'Example Client', reportFormat: 'Conclusion of Value', businessAddress: '12 Main Street',
    city: 'Buffalo', state: 'NY', zipCode: '14216', subjectContactEmail: 'avery@example.com',
    subjectContactPhone: '716-555-0101', bidAmount: '1200.50', discount: '100', additionalCharges: '25.25',
    rush: true, pdfOnly: true,
    clientCompany: 'Client Company', clientName: 'Jordan Smith', clientStreetAddress: '50 Client Avenue',
    clientCity: 'Albany', clientState: 'NY', clientZipCode: '01234', clientPhone: '518-555-0100', clientEmail: 'jordan@client.example',
};

test('maps client information separately from subject details and leaves uncollected fees blank', () => {
    expect(agreementValues(bid)).toMatchObject({ Company_Name: 'Client Company', Company_Street: '50 Client Avenue', Client_Name: 'Jordan Smith',
        Company_City: 'Albany, NY, 01234', Company_Phone: '518-555-0100', Client_Email: 'jordan@client.example',
        RUSH_RATE: '', CONS_RATE: '', BV_BID: '$1125.75', Contact_Name: 'Avery Wilson', pdfOnlySelected: true });
});

test('leaves missing client fields blank without borrowing subject or intended-user information', () => {
    expect(agreementValues({ intendedUser: 'Intended user', name: 'Subject Contact', city: 'Buffalo' })).toMatchObject({
        Company_Name: '', Client_Name: '', Company_Street: '', Company_City: '', Company_Phone: '', Client_Email: '',
    });
});

test('shows a rush discount as a deduction and includes it in the agreement total', () => {
    const legacy = {
        ...bid, rushDiscount: '50.25',
        calculationRules: {
            'Business Valuation (BV)': calculationTerms(bid).map((term) => (
                term.field === 'rushDiscount' ? { ...term, operation: 'subtract', when: 'rush' } : term
            )),
        },
    };
    expect(agreementValues(legacy)).toMatchObject({ RUSH_RATE: '-$50.25', BV_BID: '$1075.50' });
    expect(agreementValues({ ...legacy, rush: false })).toMatchObject({ RUSH_RATE: '', BV_BID: '$1125.75' });
});

test('fills the two-page agreement with editable contact details and saved pricing', async () => {
    const template = Uint8Array.from(fs.readFileSync(path.join(process.cwd(), 'public/agreements/business-valuation-engagement.pdf')));
    const valuation = {
        ...bid, appraisalType: 'Calculation Valuation', reportFormat: '', calculationVersion: 'flat-v1',
        rushFee: '400.00', rushDiscount: '25.00', consolidationFee: true,
        calculationRules: { 'Calculation Valuation': [{ field: 'consolidationFee', multiplier: '175.25', operation: 'add', when: 'always' }] },
    };
    const blob = await generateEngagementAgreement(valuation, template);
    const bytes = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(Uint8Array.from(new Uint8Array(reader.result)));
        reader.onerror = reject;
        reader.readAsArrayBuffer(blob);
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    const form = pdf.getForm();
    expect(form.getTextField('Reference_Number').getText()).toBe('BID-000021');
    expect(form.getTextField('Subject_Business').getText()).toBe('Example Business');
    expect(form.getTextField('RUSH_RATE').getText()).toBe('$400.00');
    expect(form.getTextField('CONS_RATE').getText()).toBe('$175.25');
    expect(form.getCheckBox('consolidationSelected').isChecked()).toBe(true);
    expect(form.getTextField('BV_BID').getText()).toBe('$1675.75');
    expect(agreementValues({ ...valuation, consolidationFee: false })).toMatchObject({ CONS_RATE: '', consolidationSelected: false });
    expect(agreementValues({ ...valuation, referenceNumber: '' }).Reference_Number).toBe('Pending bid creation');
    expect(agreementValues({ ...valuation, rush: false }).RUSH_RATE).toBe('');
    const [cover, pricing] = pdf.getPages();
    expect(form.getTextField('Reference_Number').acroField.getWidgets()[0].P()).toEqual(cover.ref);
    const coverStreams = cover.node.Contents().asArray();
    const coverText = Buffer.from(decodePDFRawStream(pdf.context.lookup(coverStreams[coverStreams.length - 1])).decode()).toString('latin1');
    const headingFontName = coverText.match(/\/(Times-Bold-\d+) 18 Tf/)[1];
    const headingFont = cover.node.Resources().lookup(PDFName.of('Font')).lookup(PDFName.of(headingFontName));
    expect(headingFont.get(PDFName.of('BaseFont')).toString()).toBe('/Times-Bold');
    expect(coverText).toContain(Buffer.from('Calculation of Value Order Engagement').toString('hex').toUpperCase());
    const pricingStreams = pricing.node.Contents().asArray();
    const pricingText = Buffer.from(decodePDFRawStream(pdf.context.lookup(pricingStreams[pricingStreams.length - 1])).decode()).toString('latin1');
    expect(pricingText).toContain('/TT4 12 Tf');
    const reportFont = pricing.node.Resources().lookup(PDFName.of('Font')).lookup(PDFName.of('TT4'));
    expect(reportFont.get(PDFName.of('BaseFont')).toString()).toContain('Calibri');
    expect(form.getFields().map((field) => field.getName())).not.toContain('Order_Type');
    expect(form.getCheckBox('reportSelected').isChecked()).toBe(true);
    expect(form.getTextField('Company_Name').getText()).toBe('Client Company');
    expect(form.getTextField('Client_Name').getText()).toBe('Jordan Smith');
    expect(form.getTextField('Company_Street').getText()).toBe('50 Client Avenue');
    expect(form.getTextField('Company_City').getText()).toBe('Albany, NY, 01234');
    expect(form.getTextField('Company_Phone').getText()).toBe('518-555-0100');
    expect(form.getTextField('Client_Email').getText()).toBe('jordan@client.example');
    expect(form.getCheckBox('rushSelected').isChecked()).toBe(true);
    expect(form.getCheckBox('pdfOnlySelected').isChecked()).toBe(true);
    expect(form.getTextField('Company_Street').isReadOnly()).toBe(false);
    const clientEmail = form.getTextField('Client_Email').acroField.getWidgets()[0].getRectangle();
    const subjectEmail = form.getTextField('Contact_Email').acroField.getWidgets()[0].getRectangle();
    expect(clientEmail.width).toBeGreaterThanOrEqual(220);
    expect(subjectEmail.width).toBeGreaterThanOrEqual(220);
    expect(clientEmail.x + clientEmail.width).toBeLessThan(subjectEmail.x);
    expect(clientEmail.y).toBe(subjectEmail.y);
});

test.each(['business-valuation', 'machinery-equipment'])('preserves original page dimensions and expected content for %s', async (type) => {
    const load = (file) => PDFDocument.load(Uint8Array.from(fs.readFileSync(path.join(process.cwd(), file))));
    const original = await load(`scripts/templates/${type}-engagement-original.pdf`);
    const template = await load(`public/agreements/${type}-engagement.pdf`);
    const streams = (document, page) => {
        const contents = document.context.lookup(page.node.get(PDFName.of('Contents')));
        const entries = contents instanceof PDFArray ? contents.asArray() : [contents];
        return entries.map((entry) => Buffer.from(decodePDFRawStream(document.context.lookup(entry)).decode()).toString('latin1'));
    };
    expect(template.getPageCount()).toBe(type === 'business-valuation' ? 2 : 3);
    template.getPages().forEach((mappedPage, index) => {
        const page = original.getPages()[index];
        expect(mappedPage.getMediaBox()).toEqual(page.getMediaBox());
        expect(mappedPage.getCropBox()).toEqual(page.getCropBox());
        const mappedStreams = streams(template, mappedPage);
        for (const content of streams(original, page)) {
            let expected = content;
            if (type === 'business-valuation' && index === 0) {
                expected = expected.replace(/(\/TT6 1 Tf\s+)\(!\)(\s+Tj)/g, '$1<95>$2');
            }
            if (type === 'machinery-equipment') {
                expected = expected.replace('1 0 0 1 72 39.46094 cm', '1 0 0 1 128 39.46094 cm');
                if (index === 1) expected = expected.replace('73 84.89258 453.1468 665.6074 re W', '73 66 453.1468 684.5 re W');
            }
            expect(mappedStreams).toContain(expected);
        }
        if (type === 'business-valuation' && index === 0) {
            expect(mappedStreams.join('\n').match(/\/TT6 1 Tf\s+<95>\s+Tj/g)).toHaveLength(9);
            const bulletFont = mappedPage.node.Resources().lookup(PDFName.of('Font')).lookup(PDFName.of('TT6'));
            expect(bulletFont.get(PDFName.of('Encoding')).toString()).toBe('/WinAnsiEncoding');
        }
    });
    const field = type === 'business-valuation' ? 'Client_Name' : 'MAE_Bid';
    const formPage = type === 'business-valuation' ? 1 : 2;
    expect(template.getForm().getTextField(field).acroField.getWidgets()[0].P()).toEqual(template.getPages()[formPage].ref);
});


test.each(['Onsite', 'Desktop'])('fills the original M&E PDF and selects only the %s checkbox', async (reportFormat) => {
    const input = { ...bid, appraisalType: MACHINERY_EQUIPMENT, reportFormat, propertyType: 'Manufacturing equipment',
        valueType: 'Fair market value', fmvContinuedUse: '1.00', fairMarketValueRemoved: '0.00',
        orderlyLiquidationValue: true, forcedLiquidationValue: '1.00', other: '1', valueDate: '2026-10-01', date: '2026-10-18', completionDays: '10' };
    const template = Uint8Array.from(fs.readFileSync(path.join(process.cwd(), 'public/agreements/machinery-equipment-engagement.pdf')));
    const blob = await generateEngagementAgreement(input, template);
    const bytes = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(Uint8Array.from(new Uint8Array(reader.result)));
        reader.onerror = reject;
        reader.readAsArrayBuffer(blob);
    });
    const pdf = await PDFDocument.load(bytes);
    const form = pdf.getForm();
    expect(pdf.getPageCount()).toBe(3);
    for (const [field, value] of Object.entries(machineryAgreementValues(input))) {
        if (typeof value === 'boolean') expect(form.getCheckBox(field).isChecked()).toBe(value);
        else if (field !== 'Value_Type') expect(form.getTextField(field).getText()).toBe(value);
    }
    expect(form.getTextField('MAE_Bid').getText()).toBe('$1287.59');
    expect(form.getTextField('Business_City').getText()).toBe('Buffalo, NY 14216');
    const streams = pdf.getPages()[0].node.Contents().asArray();
    const content = Buffer.from(decodePDFRawStream(pdf.context.lookup(streams[streams.length - 1])).decode()).toString('latin1');
    const valueLines = Array.from(content.matchAll(/<([0-9A-F]+)> Tj/g), ([, hex]) => Buffer.from(hex, 'hex').toString('latin1'));
    expect(valueLines.length).toBeGreaterThan(1);
    expect(valueLines.join(' ')).toBe('Fair market value; FMV in Continued Use; Orderly Liquidation Value; Forced Liquidation Value; Other');
    expect(form.getTextField('Value_Date').getText()).toBe('10/01/2026');
    expect(form.getTextField('Request_Date').getText()).toBe('10/18/2026');
    expect(form.getTextField('business_days').getText()).toBe('10 business days');
    expect(form.getTextField('Company_Name').getText()).toBe('Client Company');
    expect(form.getFields().map((field) => field.getName())).not.toContain('BV_BID');
});
