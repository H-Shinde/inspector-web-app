from decimal import Decimal, InvalidOperation
import json
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from .models import BidSettings
from .tier_rates import default_tier_tables, validate_tier_tables
from .calculation import FIELDS, CHECKBOX_FIELDS, ASSET_FIELDS, TYPES, default_rules, validate_rules, current_settings_rules


@require_http_methods(['GET', 'PUT'])
def bid_settings(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Sign in required.'}, status=401)
    settings, _ = BidSettings.objects.get_or_create(owner=request.user)
    if request.method == 'PUT':
        try:
            data = json.loads(request.body)
            if not isinstance(data, dict) or not {'rules'} <= set(data) or set(data) - {'rules', 'tierRates', 'valuationRates'}:
                raise ValueError('Provide calculation rules.')
            rules = current_settings_rules(validate_rules(data['rules']))
            tables = validate_tier_tables(data.get('tierRates', settings.tierRates))
            rates = data.get('valuationRates', {'cvRate': settings.cvRate, 'bvRate': settings.bvRate})
            if not isinstance(rates, dict) or set(rates) != {'cvRate', 'bvRate'}:
                raise ValueError('Provide both CV and BV default rates.')
            rates = {key: Decimal(str(value)) for key, value in rates.items()}
            if any(not value.is_finite() or value < 0 or value > 1000000 or value != value.quantize(Decimal('.01')) for value in rates.values()):
                raise ValueError('CV and BV rates must be nonnegative amounts with up to two decimals.')
        except (ValueError, InvalidOperation, UnicodeDecodeError) as error:
            return JsonResponse({'error': str(error)}, status=400)
        settings.rules = rules
        settings.tierRates = tables
        settings.cvRate = rates['cvRate']
        settings.bvRate = rates['bvRate']
        settings.save(update_fields=['rules', 'tierRates', 'cvRate', 'bvRate'])
    return JsonResponse({
        'valuationRates': {'cvRate': format(settings.cvRate, '.2f'), 'bvRate': format(settings.bvRate, '.2f')},
        'rules': current_settings_rules(settings.rules),
        'tierRates': settings.tierRates,
        'tierDefaults': default_tier_tables(),
        'defaults': default_rules(),
        'fields': [{'field': field, 'label': label, 'checkbox': field in CHECKBOX_FIELDS, 'percentage': field in ASSET_FIELDS} for field, label in FIELDS.items()],
        'types': TYPES,
    })
