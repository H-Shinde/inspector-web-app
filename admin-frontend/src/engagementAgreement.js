import { tierPricingVersions } from './tierRates';
import { bidReportType } from './appraisalTypes';
import { decodePDFRawStream, drawLine, drawText, PDFDocument, PDFHexString, PDFName, degrees, layoutMultilineText, rgb, StandardFonts, TextAlignment } from 'pdf-lib';
import { calculateTotalBid } from './bidFields';
import { calculationTerms } from './bidCalculation';

export const BUSINESS_VALUATION = 'Business Valuation (BV)';
export const MACHINERY_EQUIPMENT = 'Machinery & Equipment (M&E)';
export const AGREEMENT_TEMPLATE = '/agreements/business-valuation-engagement.pdf';
export const MACHINERY_AGREEMENT_TEMPLATE = '/agreements/machinery-equipment-engagement.pdf';

const money = (value) => value === '' || value === undefined || value === null ? '' : `$${Number(value).toFixed(2)}`;

export function agreementValues(bid) {
    const reportType = bidReportType(bid) || 'Business Valuation';
    const usesRushFee = ['flat-v1', 'rates-v1', ...tierPricingVersions].includes(bid.calculationVersion);
    const rushAmount = usesRushFee ? bid.rushFee : bid.rushDiscount;
    const consolidationSelected = bid.consolidationFee === true;
    const consolidationRate = calculationTerms(bid).find((term) => term.field === 'consolidationFee')?.multiplier;
    const rushDeduction = !usesRushFee && calculationTerms(bid).find((term) => term.field === 'rushDiscount')?.operation === 'subtract';
    return {
        Order_Type: `${reportType} Order Engagement`,
        Report_Type: reportType,
        BV_RATE: money(bid.bidAmount),
        RUSH_RATE: bid.rush === true && Number(rushAmount) > 0 ? `${rushDeduction ? '-' : ''}${money(rushAmount)}` : '',
        CONS_RATE: consolidationSelected ? money(consolidationRate ?? '0.00') : '',
        OTHER_RATE: money(bid.additionalCharges),
        PDF_DISC: money(bid.discount),
        BV_BID: money(calculateTotalBid(bid)),
        Company_Name: bid.clientCompany || '',
        Client_Name: bid.clientName || '',
        Company_Street: bid.clientStreetAddress || '',
        Company_City: [bid.clientCity, bid.clientState, bid.clientZipCode].filter(Boolean).join(', '),
        Company_Phone: bid.clientPhone || '',
        Client_Email: bid.clientEmail || '',
        Subject_Business: bid.businessName || '',
        Contact_Name: bid.name || '',
        Business_Address: bid.businessAddress || '',
        Business_City: [bid.city, bid.state, bid.zipCode].filter(Boolean).join(', '),
        Contact_Phone: bid.subjectContactPhone || '',
        Contact_Email: bid.subjectContactEmail || '',
        Reference_Number: bid.referenceNumber || 'Pending bid creation',
        reportSelected: true,
        rushSelected: bid.rush === true,
        consolidationSelected,
        chargesSelected: Number(bid.additionalCharges) > 0,
        pdfOnlySelected: bid.pdfOnly === true,
        noHardCopySelected: bid.pdfOnly === true,
    };
}

const agreementDate = (value) => (value || '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2/$3/$1');

const machineryValueTypes = [
    ['fmvContinuedUse', 'FMV in Continued Use'],
    ['fairMarketValueRemoved', 'Fair Market Value Removed'],
    ['orderlyLiquidationValue', 'Orderly Liquidation Value'],
    ['forcedLiquidationValue', 'Forced Liquidation Value'],
    ['other', 'Other'],
];

function machineryValueType(bid) {
    const types = machineryValueTypes
        .filter(([field]) => bid[field] === 'true' || Number(bid[field]) > 0)
        .map(([, label]) => label);
    const enteredType = bid.valueType?.trim();
    if (enteredType && !types.some((label) => label.toLowerCase() === enteredType.toLowerCase())) types.unshift(enteredType);
    return types.join('; ');
}

export function machineryAgreementValues(bid) {
    return {
        Property_Type: bid.propertyType || '',
        Subject_Business: bid.businessName || '',
        Business_Address: bid.businessAddress || '',
        Business_City: [[bid.city, bid.state].filter(Boolean).join(', '), bid.zipCode].filter(Boolean).join(' '),
        Contact_Name: bid.name || '',
        Contact_Email: bid.subjectContactEmail || '',
        Contact_Phone: bid.subjectContactPhone || '',
        Value_Date: agreementDate(bid.valueDate),
        Company_Name: bid.clientCompany || '',
        Value_Type: machineryValueType(bid),
        MAE_Bid: money(calculateTotalBid(bid)),
        business_days: bid.completionDays !== undefined && bid.completionDays !== null && bid.completionDays !== '' ? `${bid.completionDays} business days` : '',
        Request_Date: agreementDate(bid.date),
        Reference_Number: bid.referenceNumber || '',
        onsiteSelected: bid.reportFormat === 'Onsite',
        desktopSelected: bid.reportFormat === 'Desktop',
    };
}

function drawUspapReportType(page, bounds, text, fallbackFont) {
    // The template's Calibri subset uses its own one-byte codes. Reuse the
    // embedded font and character map so this text matches "USPAP Compliant".
    const fonts = page.node.Resources()?.lookup(PDFName.of('Font'));
    const { x, y, width } = bounds;
    const baseline = y + 3;
    const drawFallback = () => page.drawText(text, { x, y: baseline, font: fallbackFont, size: Math.min(12, width / fallbackFont.widthOfTextAtSize(text, 1)) });
    const name = PDFName.of('TT4');
    const font = fonts?.lookup(name);
    const cmap = font?.lookup(PDFName.of('ToUnicode'));
    if (!cmap) return drawFallback();
    const mapping = String.fromCharCode(...decodePDFRawStream(cmap).decode());
    const codes = new Map();
    for (const [, startHex, endHex, unicodeHex] of mapping.matchAll(/<([0-9a-f]{2})>\s*<([0-9a-f]{2})>\s*<([0-9a-f]{4})>/gi)) {
        const start = parseInt(startHex, 16);
        const end = parseInt(endHex, 16);
        const unicode = parseInt(unicodeHex, 16);
        for (let code = start; code <= end; code += 1) codes.set(String.fromCharCode(unicode + code - start), code);
    }
    const bytes = [...text].map((character) => codes.get(character));
    if (bytes.some((code) => code === undefined)) return drawFallback();
    const encoded = PDFHexString.of(bytes.map((code) => code.toString(16).padStart(2, '0')).join(''));
    const firstCode = font.lookup(PDFName.of('FirstChar')).asNumber();
    const widths = font.lookup(PDFName.of('Widths'));
    const textWidth = bytes.reduce((total, code) => total + widths.lookup(code - firstCode).asNumber(), 0) / 1000;
    page.pushOperators(...drawText(encoded, {
        font: name, size: Math.min(12, width / textWidth), x, y: baseline,
        color: rgb(0, 0, 0), rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0),
    }));
}

export async function generateEngagementAgreement(bid, templateBytes) {
    const isMachinery = bid.appraisalType === MACHINERY_EQUIPMENT;
    if (!templateBytes) {
        const response = await fetch(isMachinery ? MACHINERY_AGREEMENT_TEMPLATE : AGREEMENT_TEMPLATE);
        if (!response.ok) throw new Error('The engagement agreement template could not be loaded.');
        templateBytes = await response.arrayBuffer();
    }
    const pdf = await PDFDocument.load(templateBytes);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const form = pdf.getForm();
    const values = isMachinery ? machineryAgreementValues(bid) : agreementValues(bid);
    for (const [name, value] of Object.entries(values)) {
        if (typeof value === 'boolean') {
            const field = form.getCheckBox(name);
            if (value) field.check(); else field.uncheck();
            // Draw just the tick; the checkbox outline is already printed in the original PDF.
            field.updateAppearances(() => ({ normal: {
                on: [
                    ...drawLine({ start: { x: 1, y: 3 }, end: { x: 3, y: 1 }, thickness: 1, color: rgb(0, 0, 0) }),
                    ...drawLine({ start: { x: 3, y: 1 }, end: { x: 6, y: 6 }, thickness: 1, color: rgb(0, 0, 0) }),
                ],
                off: [],
            } }));
        } else {
            const field = form.getTextField(name);
            const text = value || '';
            const bounds = field.acroField.getWidgets()[0].getRectangle();
            const width = bounds.width - 4;
            if (name === 'Order_Type') {
                const headingFont = await pdf.embedFont(StandardFonts.TimesRomanBold);
                const size = Math.min(18, width / headingFont.widthOfTextAtSize(text, 1));
                const x = bounds.x + (bounds.width - headingFont.widthOfTextAtSize(text, size)) / 2;
                pdf.getPages()[0].drawText(text, { font: headingFont, size, x, y: bounds.y + 4 });
                form.removeField(field);
                continue;
            }
            if (name === 'Report_Type') {
                drawUspapReportType(pdf.getPages()[1], bounds, text, font);
                form.removeField(field);
                continue;
            }
            if (name === 'Value_Type' && text) {
                const options = {
                    font, alignment: TextAlignment.Left,
                    bounds: { x: bounds.x + 2, y: bounds.y + 2, width, height: bounds.height - 4 },
                };
                const size = Math.min(10, layoutMultilineText(text, options).fontSize);
                const { lines } = layoutMultilineText(text, { ...options, fontSize: size });
                for (const line of lines) {
                    pdf.getPages()[0].drawText(line.text, { font, size, x: line.x, y: line.y });
                }
                form.removeField(field);
                continue;
            }
            field.setText(text);
            field.setFontSize(text ? Math.min(10, width / font.widthOfTextAtSize(text, 1)) : 10);
        }
    }
    form.updateFieldAppearances(font);
    // Keep uncollected details editable for completion and leave signatures unsigned.
    return new Blob([await pdf.save()], { type: 'application/pdf' });
}

async function agreementStore(mode, operation) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('bison-agreements', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('agreements');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction('agreements', mode);
            const request = operation(transaction.objectStore('agreements'));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error || new Error('Agreement storage was interrupted.'));
        });
    } finally { db.close(); }
}

export const saveAgreement = (referenceNumber, blob) => agreementStore('readwrite', (store) => store.put(blob, referenceNumber));
export const readAgreement = (referenceNumber) => agreementStore('readonly', (store) => store.get(referenceNumber));
export const deleteAgreement = (referenceNumber) => agreementStore('readwrite', (store) => store.delete(referenceNumber));

export function downloadAgreement(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
