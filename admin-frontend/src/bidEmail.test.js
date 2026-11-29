import { businessValuationEmail, bidEmailLink } from './bidEmail';

test('fills the supplied BV email format with client and bid values', () => {
    const email = businessValuationEmail({ clientName: 'Jordan Smith', clientEmail: 'jordan@example.com', reportFormat: 'Detailed', businessName: 'Example Co', bidAmount: '1200', discount: '100', completionDays: '10', referenceNumber: 'BID-000021' });
    expect(email.to).toBe('jordan@example.com');
    expect(email.body).toBe('Jordan,\n\nBison Valuation can complete a USPAP Detailed report of Example Co for $1100.00 completed in 10 business days, from a signed Engagement Agreement.\n\nBison Valuation is accredited by 2 separate business valuation societies, the National Association of Certified Valuators and Analysts and the International Society of Business Appraisers.\n\nRef.: BID-000021');
    const link = bidEmailLink({ ...email, subject: 'Proposal & pricing' });
    expect(link).toContain('subject=Proposal%20%26%20pricing');
    expect(link).toContain('%0A');
});


test.each([
    ['Calculation Valuation', 'Calculation of Value'],
    ['Business Valuation (BV)', 'Business Valuation'],
])('uses the selected report type for %s without hard wrapping the paragraphs', (appraisalType, label) => {
    const { body } = businessValuationEmail({ appraisalType, reportFormat: '', referenceNumber: 'BID-000042' });
    expect(body).toContain(`USPAP ${label} report`);
    expect(body).toContain('Ref.: BID-000042');
    expect(body.split('\n\n').every((paragraph) => !paragraph.includes('\n'))).toBe(true);
});
