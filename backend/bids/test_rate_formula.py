from django.test import TestCase
from django.contrib.auth import get_user_model
from .forms import BidForm


class RateFormulaTests(TestCase):
    def test_onsite_and_desktop_use_counts_and_conditional_fees(self):
        user = get_user_model().objects.create_user(username='rates')
        values = dict(date='2026-11-03', appraisalType='Machinery & Equipment (M&E)', businessName='Demo', name='Contact',
                      inspectionRate='20', appraisalRate='30', nonAppraisalRate='10',
                      totalInspectedItems='10', totalNonInspectedItems='5', rush=True,
                      rushFee='100', pdfOnly=True, discount='50', reportFormat='Onsite')
        for report, expected in [('Onsite', '255.00'), ('Desktop', '125.00')]:
            form = BidForm({**values, 'reportFormat': report}, user=user)
            self.assertTrue(form.is_valid(), form.errors)
            bid = form.save(commit=False)
            self.assertEqual(str(bid.totalBid), expected)
            self.assertEqual(bid.totalInspectedItems, 10)
        form = BidForm({**values, 'consolidationFee': True}, user=user)
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(str(form.save(commit=False).totalBid), '355.00')

    def test_tier_quantity_boundaries(self):
        from .tier_rates import rate, APPRAISED_INSPECTION, NON_APPRAISED_INSPECTION, APPRAISAL
        for count, expected in [(1, '10.00'), (10, '10.00'), (11, '11.00'), (20, '11.00'), (21, '12.00'), (30, '12.00'), (31, '13.00'), (40, '13.00'), (41, '14.00'), (100, '14.00')]:
            self.assertEqual(str(rate(APPRAISED_INSPECTION, 1, count)), expected)
        self.assertEqual(str(rate(NON_APPRAISED_INSPECTION, 5, 41)), '9.00')
        self.assertEqual(str(rate(APPRAISAL, 4, 31)), '11.00')
