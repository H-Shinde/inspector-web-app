import { getBidSections, getNewBidSections } from './bidSections';

test('Desktop M&E omits Inspection Fees and keeps appraisal rates', () => {
    const titles = getBidSections('Machinery & Equipment (M&E)', 'Desktop').map(([title]) => title);
    expect(titles).not.toContain('Inspection Fees');
    expect(titles).toContain('Appraisal Rates');
});
test('Onsite M&E retains Inspection Fees', () => {
    expect(getBidSections('Machinery & Equipment (M&E)', 'Onsite').map(([title]) => title)).toContain('Inspection Fees');
});

test('Onsite M&E shows both calculated totals in Pricing', () => {
    const { Pricing } = Object.fromEntries(getNewBidSections('Machinery & Equipment (M&E)', 'Onsite'));
    expect(Pricing).toContainEqual(['total', 'Inspection Total', 'subtotal']);
    expect(Pricing).toContainEqual(['totalAppraisal', 'Appraisal Total', 'subtotal']);
});

test('Onsite exposes independent tier controls in their respective sections', () => {
    const sections = Object.fromEntries(getBidSections('Machinery & Equipment (M&E)', 'Onsite'));
    expect(sections['Appraisal Rates']).toContainEqual(['appraisalTier', 'Appraisal tier', 'tier']);
    expect(sections['Inspection Fees']).toContainEqual(['inspectionTier', 'Inspection tier', 'tier']);
    expect(Object.values(sections).flat().filter(([, , type]) => type === 'tier')).toHaveLength(2);
});


test.each(['Business Valuation (BV)', 'Calculation Valuation'])('%s Add Bid omits M&E sections and keeps an appraisal fee', type => {
    const sections = getNewBidSections(type, '');
    const titles = sections.map(([title]) => title);
    expect(titles).not.toContain('Asset Valuation');
    expect(titles).not.toContain('Inspection Fees');
    expect(titles).not.toContain('Appraisal Rates');
    expect(Object.fromEntries(sections).Pricing).toContainEqual(['bidAmount', type === 'Calculation Valuation' ? 'CV Rate' : 'BV Rate', 'number']);
});
