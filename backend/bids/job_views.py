import json
import uuid
from decimal import Decimal, InvalidOperation
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_http_methods
from .models import bid_item_count, Job, Bid, Inspector, initial_job_section_details
from .forms import JobImportForm
from .inspection_items import merge_inspection_items, parts_from_items, current_job_items, inspection_quantity, validate_unique_serial_numbers

RATES = ['count', 'inspectionRate', 'customInspectionRate', 'additionalInspectionCharge', 'appraisalRate', 'customAppraisalRate', 'additionalAppraisalCharge']
SECTIONS = {
    'Appraised Items': RATES, 'Non Appraised Items': RATES,
    'Asset Valuation': ['fmvContinuedUse', 'fairMarketValueRemoved', 'orderlyLiquidationValue', 'forcedLiquidationValue', 'other', 'additionalLocations'],
    'Inspection Fees': ['totalInspectedItems', 'totalNonInspectedItems', 'locationSurcharge', 'totalAppraisal', 'rush', 'pdfDiscount', 'total', 'nonRushTotal', 'meNote'],
}
ITEM_FIELDS = ['name', 'qty', 'condition', 'type', 'make', 'model', 'serialNumber', 'year', 'hoursMiles', 'photoNumber', 'referenceNumber', 'comments']


def serialize_job(job, inspector_app=False):
    from .views import serialize_bid
    result = serialize_bid(job.source_bid, include_job=False)
    current_items = current_job_items(job)
    photo_groups = {}
    prefix = '/api/inspector/item-photos/' if inspector_app else '/api/item-photos/'
    for photo in job.inspection_photos.all():
        photo_groups.setdefault(photo.partId, []).append({'id': photo.pk, 'name': photo.name, 'url': f'{prefix}{photo.pk}/'})
    current_items = [{**item, 'photos': photo_groups.get(item['itemId'], [])} for item in current_items]
    current_parts = [{**part, 'photos': photo_groups.get(part['id'], [])} for part in parts_from_items(current_items, job.inspectionParts)]
    section_details = job.sectionDetails.copy()
    bid_sections = initial_job_section_details(job.source_bid)
    for section in ('Appraised Items', 'Non Appraised Items'):
        section_details[section] = {**bid_sections[section], **section_details.get(section, {})}
    result.update({
        'id': job.pk, 'jobId': job.pk, 'referenceNumber': f'JOB-{job.pk:06d}', 'sourceBidId': job.source_bid_id,
        'externalReference': job.externalReference,
        'sourceBidReference': job.source_bid.referenceNumber, 'sourceBidBackend': 'django', 'recordType': 'Job',
        'status': job.status, 'previousStatus': job.previousStatus, 'revision': job.revision,
        'inspectorId': job.inspector_id, 'inspector': job.inspector.name if job.inspector else '',
        'inspectorEmail': job.inspector.email if job.inspector else '',
        'inspectorEmailFor': job.inspector.name if job.inspector else '',
        'items': current_items, 'sectionDetails': section_details, 'valuationHistory': job.valuationHistory,
        'expectedItemCount': bid_item_count(job.source_bid),
        'expectedAppraisedItemCount': job.source_bid.totalInspectedItems,
        'inspectionParts': current_parts, 'reviewNotes': job.reviewNotes,
        'createdAt': job.createdAt, 'completedAt': job.completedAt, 'deletedAt': job.deletedAt,
        'pdf': result.get('engagementAgreement', ''),
    })
    if inspector_app:
        appraised = section_details['Appraised Items']
        fees = section_details.get('Inspection Fees', {})
        compensation = (
            Decimal(appraised.get('count') or '0') * Decimal(appraised.get('inspectionRate') or '0')
            + Decimal(fees.get('locationSurcharge') or '0')
            + Decimal(appraised.get('additionalInspectionCharge') or '0')
        )
        result['compensation'] = f'{compensation:.2f}'
    return result


def body(request):
    if len(request.body) > 2 * 1024 * 1024:
        raise ValueError('Job data is too large.')
    data = json.loads(request.body)
    if not isinstance(data, dict):
        raise ValueError('Provide a JSON object.')
    return data


def clean_items(items):
    if not isinstance(items, list) or len(items) > 5000:
        raise ValueError('Provide up to 5000 items.')
    result, seen = [], set()
    for item in items:
        if not isinstance(item, dict) or set(item) - set(ITEM_FIELDS + ['itemId', 'photos', 'appraised']):
            raise ValueError('Invalid item fields.')
        appraised = item.get('appraised', True)
        if not isinstance(appraised, bool):
            raise ValueError('Choose whether each item is appraised.')
        cleaned = {}
        for field in ITEM_FIELDS:
            value = item.get(field, '')
            if not isinstance(value, (str, int)) or isinstance(value, bool) or len(str(value)) > 4000:
                raise ValueError(f'Invalid item {field}.')
            cleaned[field] = str(value).strip()
        if not cleaned['name']:
            raise ValueError('Each item needs a name.')
        if cleaned['condition'] and cleaned['condition'] not in ['Very Good', 'Good', 'Fair', 'Poor', 'Scrap']:
            raise ValueError('Choose Very Good, Good, Fair, Poor or Scrap for condition.')
        if cleaned['year'] and cleaned['year'].upper() != 'N/A' and (not cleaned['year'].isascii() or not cleaned['year'].isdigit() or len(cleaned['year']) != 4 or int(cleaned['year']) < 1000):
            raise ValueError('Enter a four-digit item year.')
        item_id = item.get('itemId') or str(uuid.uuid4())
        if not isinstance(item_id, str) or len(item_id) > 100 or item_id in seen:
            raise ValueError('Item IDs must be unique.')
        seen.add(item_id)
        result.append({**cleaned, 'itemId': item_id, 'appraised': appraised})
    return result


def clean_sections(sections):
    if not isinstance(sections, dict) or set(sections) - set(SECTIONS):
        raise ValueError('Invalid job section.')
    result = {}
    for section, fields in sections.items():
        if not isinstance(fields, dict) or set(fields) - set(SECTIONS[section]):
            raise ValueError('Invalid job section fields.')
        result[section] = {}
        for field, value in fields.items():
            if not isinstance(value, (str, int, float)) or isinstance(value, bool) or len(str(value)) > 4000:
                raise ValueError(f'Invalid {field}.')
            text = str(value).strip()
            if text and field not in ['other', 'additionalLocations', 'meNote']:
                try:
                    number = Decimal(text)
                    if not number.is_finite() or number < 0 or number > Decimal('9999999999.99') or number != number.quantize(Decimal('.01')):
                        raise ValueError(f'{field} must be a nonnegative amount with up to two decimals.')
                    if field in ['count', 'totalInspectedItems', 'totalNonInspectedItems'] and number != number.to_integral_value():
                        raise ValueError(f'{field} must be a whole number.')
                except InvalidOperation:
                    raise ValueError(f'Enter a valid {field}.')
            result[section][field] = text
    return result


def create_imported_job(owner, form):
    bid = form.save(commit=False)
    bid.owner = owner
    bid.status = 'Accepted'
    bid.calculationVersion = 'manual-job'
    bid.save()
    return Job.objects.create(owner=owner, source_bid=bid, sectionDetails=initial_job_section_details(bid),
                              externalReference=form.cleaned_data['externalReference'])


def import_jobs(owner, rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 200:
        return JsonResponse({'error': 'Upload between 1 and 200 jobs at a time.'}, status=400)
    existing = set(Job.objects.filter(owner=owner, externalReference__in=[
        row['externalReference'].strip() for row in rows
        if isinstance(row, dict) and isinstance(row.get('externalReference'), str) and row['externalReference'].strip()
    ]).values_list('externalReference', flat=True))
    forms_to_save, errors = [], []
    for index, row in enumerate(rows, start=2):
        if not isinstance(row, dict):
            errors.append(f'Row {index}: Invalid job data.')
            continue
        form = JobImportForm(row)
        if not form.is_valid():
            errors.extend(f'Row {index}, {field}: {message}' for field, messages in form.errors.items() for message in messages)
            continue
        reference = form.cleaned_data['externalReference']
        if reference and reference in existing:
            errors.append(f'Row {index}: Reference number "{reference}" is already in use.')
        if reference:
            existing.add(reference)
        forms_to_save.append(form)
    if errors:
        return JsonResponse({'error': 'No jobs were imported. ' + ' '.join(errors)}, status=400)
    try:
        with transaction.atomic():
            for form in forms_to_save:
                create_imported_job(owner, form)
    except IntegrityError:
        return JsonResponse({'error': 'No jobs were imported. A reference number may already be in use.'}, status=409)
    return JsonResponse({'imported': len(forms_to_save)}, status=201)


@require_http_methods(['GET', 'POST'])
@transaction.atomic
def jobs(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Sign in required.'}, status=401)
    if request.method == 'POST':
        try:
            data = body(request)
            if set(data) == {'jobs'}:
                return import_jobs(request.user, data['jobs'])
            if set(data) != {'bidId'} or not isinstance(data['bidId'], int) or isinstance(data['bidId'], bool):
                raise ValueError('Provide a bid ID.')
        except (ValueError, UnicodeDecodeError) as error:
            return JsonResponse({'error': str(error)}, status=400)
        bid = get_object_or_404(Bid.objects.select_for_update(), pk=data['bidId'], owner=request.user)
        if bid.status != 'Accepted':
            return JsonResponse({'error': 'Only accepted bids can become jobs.'}, status=409)
        job, created = Job.objects.get_or_create(source_bid=bid, defaults={
            'owner': request.user,
            'sectionDetails': initial_job_section_details(bid),
        })
        return JsonResponse(serialize_job(job), status=201 if created else 200)
    records = Job.objects.filter(owner=request.user).select_related('source_bid', 'inspector').prefetch_related('inspection_photos').order_by('-createdAt', '-id')
    records = records.filter(status__in=['Complete', 'Deleted']) if request.GET.get('history') == '1' else records.exclude(status__in=['Complete', 'Deleted'])
    return JsonResponse({'jobs': [serialize_job(job) for job in records]})


@require_http_methods(['GET', 'PATCH', 'DELETE'])
@transaction.atomic
def job_detail(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Sign in required.'}, status=401)
    job = get_object_or_404(Job.objects.select_for_update().select_related('source_bid', 'inspector'), pk=pk, owner=request.user)
    if request.method == 'GET':
        return JsonResponse(serialize_job(job))
    try:
        data = body(request) if request.method == 'PATCH' else {'status': 'Deleted'}
        if set(data) - {'inspectorId', 'items', 'sectionDetails', 'status', 'revision', 'reviewNotes'}:
            raise ValueError('Only job assignment, items, sections and status can be changed.')
        if 'revision' in data and (type(data['revision']) is not int or data['revision'] != job.revision):
            return JsonResponse({'error': 'This job changed elsewhere. Reload before saving.'}, status=409)
        if job.status in ['Complete', 'Deleted']:
            return JsonResponse({'error': 'Archived jobs are read-only.'}, status=409)
        review_status = data.get('status')
        if review_status in ['Complete', 'Needs Changes']:
            if job.status != 'Pending Review':
                return JsonResponse({'error': 'Only an inspection pending review can be approved or returned for changes.'}, status=409)
            if 'revision' not in data:
                raise ValueError('Provide the job revision when reviewing an inspection.')
            if 'inspectorId' in data:
                raise ValueError('Review the inspection separately from assignment changes.')
        if 'reviewNotes' in data:
            if review_status != 'Needs Changes':
                raise ValueError('Provide review feedback when requesting changes.')
            notes = data['reviewNotes']
            if not isinstance(notes, str) or not notes.strip() or len(notes) > 4000:
                raise ValueError('Describe the changes needed (up to 4000 characters).')
            job.reviewNotes = notes.strip()
        if review_status == 'Needs Changes' and 'reviewNotes' not in data:
            raise ValueError('Describe the changes the inspector needs to make.')
        if review_status == 'Pending Review' and job.status != 'Pending Review':
            return JsonResponse({'error': 'The inspector must submit the inspection for review.'}, status=409)
        if 'items' in data:
            if 'revision' not in data:
                raise ValueError('Provide the job revision when updating items.')
            previous_items = current_job_items(job)
            job.items = clean_items(data['items'])
            validate_unique_serial_numbers(job.items, 'serialNumber')
            expected = job.source_bid.totalInspectedItems
            if expected is not None:
                total_quantity = inspection_quantity([{**item, 'qty': item.get('qty') or '1'} for item in job.items], appraised_only=True)
                if total_quantity > expected:
                    previous_quantity = inspection_quantity([
                        {**item, 'qty': item.get('qty') or '1'} for item in previous_items
                    ], appraised_only=True)
                    if total_quantity > previous_quantity:
                        raise ValueError(f'A total of {total_quantity} appraised units exceeds the bid limit of {expected}.')
            job.inspectionParts = parts_from_items(job.items, job.inspectionParts, only_saved=True)
        if 'sectionDetails' in data:
            for section, changes in clean_sections(data['sectionDetails']).items():
                job.sectionDetails[section] = {**job.sectionDetails.get(section, {}), **changes}
                if section in ['Asset Valuation', 'Inspection Fees']:
                    job.valuationHistory = (job.valuationHistory + [{'jobId': str(job.pk), 'section': section, 'status': 'Saved', 'savedAt': timezone.now().isoformat(), 'values': job.sectionDetails[section].copy()}])[-200:]
        if 'inspectorId' in data:
            inspector_id = data['inspectorId']
            if inspector_id is None:
                job.inspector = None
                job.status = 'Unassigned'
            else:
                if type(inspector_id) is not int:
                    raise ValueError('Choose a valid inspector.')
                inspector = Inspector.objects.filter(pk=inspector_id, owner=request.user, is_active=True).first()
                if inspector is None:
                    raise ValueError('Choose an active inspector belonging to your account.')
                job.inspector = inspector
                job.status = 'Assigned'
        if 'status' in data:
            status = data['status']
            if status not in ['Unassigned', 'Assigned', 'In-Progress', 'Pending Review', 'Needs Changes', 'Complete', 'Deleted']:
                raise ValueError('Choose a valid job status.')
            if status in ['Assigned', 'In-Progress', 'Pending Review', 'Needs Changes'] and job.inspector is None:
                raise ValueError('Assign an inspector before advancing the job.')
            if status == 'Unassigned' and job.inspector is not None:
                raise ValueError('Remove the inspector to mark a job unassigned.')
            job.previousStatus = job.status
            job.status = status
            if status == 'Complete': job.completedAt = timezone.now()
            if status == 'Needs Changes': job.completedAt = None
            if status == 'Deleted': job.deletedAt = timezone.now()
        job.revision += 1
        job.save()
    except (ValueError, UnicodeDecodeError) as error:
        return JsonResponse({'error': str(error)}, status=400)
    return JsonResponse(serialize_job(job))
