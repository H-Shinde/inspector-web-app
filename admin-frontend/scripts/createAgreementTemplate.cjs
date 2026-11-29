// Overlays AcroForm fields on the original PDF; never rebuilds its pages.
// Usage: node scripts/createAgreementTemplate.cjs input.pdf field-metadata.json output.pdf
const fs = require('fs');
const { basename } = require('path');
const { PDFArray, PDFDocument, PDFName, StandardFonts, decodePDFRawStream, rgb } = require('pdf-lib');

function replaceBusinessValuationBullets(pdf, font) {
    const page = pdf.getPages()[0];
    const bullet = font.encodeText('•').toString();
    let replaced = 0;
    // TT6 is the source font subset for the Apple-logo list markers on page one.
    const contents = page.node.Contents();
    const refs = contents instanceof PDFArray ? contents.asArray() : [page.node.get(PDFName.of('Contents'))];
    for (const ref of refs) {
        const stream = pdf.context.lookup(ref);
        const original = Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1');
        const updated = original.replace(/(\/TT6 1 Tf\s+)\(!\)(\s+Tj)/g, (_, prefix, suffix) => {
            replaced += 1;
            return prefix + bullet + suffix;
        });
        if (updated !== original) pdf.context.assign(ref, pdf.context.flateStream(Buffer.from(updated, 'latin1')));
    }
    if (replaced !== 9) throw new Error('Expected nine business valuation list markers.');
    page.node.setFontDictionary(PDFName.of('TT6'), font.ref);
}

function formatBusinessValuationPages(pdf, font) {
    const [cover, pricing] = pdf.getPages();
    replaceBusinessValuationBullets(pdf, font);
    pdf.removePage(2);

    cover.drawText('Ref.', { x: 445, y: 750, size: 10, font });
    pricing.drawText('Client Information', { x: 60, y: 254, size: 13, font });
    pricing.drawText('Subject Information', { x: 324, y: 254, size: 13, font });
    pricing.drawText('Signature', { x: 60, y: 74, size: 10, font });
    pricing.drawLine({ start: { x: 60, y: 57 }, end: { x: 288, y: 57 }, thickness: 0.5 });

    for (const [index, page] of [cover, pricing].entries()) {
        page.drawRectangle({ x: 506, y: 32, width: 57, height: 18, color: rgb(1, 1, 1), borderWidth: 0 });
        page.drawText(`Page ${index + 1} of 2`, { x: 513, y: 37, size: 8, font });
    }
}

function formatMachineryPages(pdf) {
    const footer = /(\b1 0 0 1 )72( 39\.46094 cm BT 16 0 0 16 0 0\s+Tm \/TT6)/;
    const rulesClip = /73 84\.89258 453\.1468 665\.6074 re W/;
    for (const [index, page] of pdf.getPages().entries()) {
        const ref = page.node.get(PDFName.of('Contents'));
        const original = Buffer.from(decodePDFRawStream(pdf.context.lookup(ref)).decode()).toString('latin1');
        // Leave the icon in place and move the footer wordmark to its right.
        let updated = original.replace(footer, (_, before, after) => before + '128' + after);
        if (updated === original) throw new Error('Expected the machinery footer wordmark.');
        if (index === 1) {
            // Keep the top of the clipping rectangle fixed and expose all the rule text present in the source.
            if (!rulesClip.test(updated)) throw new Error('Expected the machinery rule clipping rectangle.');
            updated = updated.replace(rulesClip, '73 66 453.1468 684.5 re W');
        }
        pdf.context.assign(ref, pdf.context.flateStream(Buffer.from(updated, 'latin1')));
    }
}

(async () => {
    const [input, metadata, output] = process.argv.slice(2);
    const pdf = await PDFDocument.load(fs.readFileSync(input));
    if (pdf.getPageCount() !== 3) throw new Error('Expected the original three-page engagement agreement.');
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    if (basename(input) === 'business-valuation-engagement-original.pdf') {
        formatBusinessValuationPages(pdf, font);
    } else if (basename(input) === 'machinery-equipment-engagement-original.pdf') {
        formatMachineryPages(pdf);
    }
    const form = pdf.getForm();
    for (const { name, checkbox, page, mask, underline, label, multiline, ...bounds } of JSON.parse(fs.readFileSync(metadata, 'utf8'))) {
        // Hide only placeholder lettering. Original text, artwork, and rules stay in place.
        if (mask) pdf.getPages()[page].drawRectangle({ ...mask, color: rgb(1, 1, 1), borderWidth: 0 });
        if (underline) pdf.getPages()[page].drawLine({ ...underline, color: rgb(0, 0, 0), thickness: 0.6 });
        if (label) {
            const { x, y, width, height } = bounds;
            pdf.getPages()[page].drawText(label, { x, y: y + height + 3, size: 10, font });
            pdf.getPages()[page].drawLine({ start: { x, y }, end: { x: x + width, y }, thickness: 0.5 });
        }
        const field = checkbox ? form.createCheckBox(name) : form.createTextField(name);
        if (multiline) field.enableMultiline();
        field.addToPage(pdf.getPages()[page], { ...bounds, borderWidth: 0, borderColor: undefined, backgroundColor: undefined, textColor: rgb(0, 0, 0) });
        if (checkbox) field.updateAppearances(() => ({ normal: { on: [], off: [] } }));
        else field.setFontSize(10);
    }
    form.updateFieldAppearances(font);
    fs.writeFileSync(output, await pdf.save());
})();
