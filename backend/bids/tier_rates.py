from decimal import Decimal, InvalidOperation

import json
from pathlib import Path

# The frontend imports this same file, keeping all 75 default cells identical.
_DEFAULT_TABLES = json.loads(Path(__file__).with_name('tier_rate_defaults.json').read_text())
APPRAISED_INSPECTION = _DEFAULT_TABLES['inspection']
NON_APPRAISED_INSPECTION = _DEFAULT_TABLES['nonAppraisedInspection']
APPRAISAL = _DEFAULT_TABLES['appraisal']
TIER_PRICING_VERSIONS = ('tiers-v1', 'tiers-v2', 'desktop-tiers-v1')


def default_appraisal_tiers():
    return [row[:] for row in APPRAISAL]


def rate(table, tier, count):
    return Decimal(table[tier - 1][min(max((count - 1) // 10, 0), 4)])


def selected_tiers(bid):
    if bid.reportFormat == 'Desktop':
        return bid.tier, bid.tier
    return (getattr(bid, 'inspectionTier', None) or bid.tier,
            getattr(bid, 'appraisalTier', None) or bid.tier)


def subtotals(bid):
    tables = getattr(bid, 'tierRates', None) or default_tier_tables()
    appraised = bid.totalInspectedItems or 0
    non_appraised = bid.totalNonInspectedItems or 0
    inspection_tier, appraisal_tier = selected_tiers(bid)
    inspection = Decimal('0')
    if bid.reportFormat != 'Desktop':
        inspection_rate = rate(tables['inspection'], inspection_tier, appraised)
        flat_rate = rate(tables['nonAppraisedInspection'], inspection_tier, non_appraised)
        if getattr(bid, 'calculationVersion', 'tiers-v1') == 'tiers-v2':
            inspection = (flat_rate if flat_rate > 0 else inspection_rate) * appraised
        else:
            inspection = inspection_rate * appraised + flat_rate * non_appraised
    non_appraisal_rate = rate(tables['appraisal'], appraisal_tier, non_appraised) if bid.reportFormat == 'Desktop' else (bid.nonAppraisalRate or 0)
    appraisal = rate(tables['appraisal'], appraisal_tier, appraised) * appraised + non_appraisal_rate * non_appraised
    return inspection, appraisal


def default_tier_tables():
    return {'inspection': [row[:] for row in APPRAISED_INSPECTION],
            'nonAppraisedInspection': [row[:] for row in NON_APPRAISED_INSPECTION],
            'appraisal': default_appraisal_tiers()}


def validate_tier_tables(tables):
    if not isinstance(tables, dict) or set(tables) != set(default_tier_tables()):
        raise ValueError('Provide all three tier tables.')
    result = {}
    for key, rows in tables.items():
        if not isinstance(rows, list) or len(rows) != 5:
            raise ValueError('Each table requires five tiers.')
        result[key] = []
        for row in rows:
            if not isinstance(row, list) or len(row) != 5:
                raise ValueError('Each tier requires five quantity rates.')
            normalized = []
            for value in row:
                try:
                    amount = Decimal(str(value))
                    if not amount.is_finite() or amount < 0 or amount > 1000000 or amount != amount.quantize(Decimal('0.01')):
                        raise ValueError()
                except (ValueError, InvalidOperation):
                    raise ValueError('Rates must be between 0 and 1000000 with at most two decimal places.')
                normalized.append(format(amount, '.2f'))
            result[key].append(normalized)
    return result
