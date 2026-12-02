import json
from uuid import uuid4

from django.http import FileResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_http_methods

from .models import Job, JobDocument


def serialize_document(document):
    return {'id': document.pk, 'createdAt': document.createdAt, 'email': document.email}


def read_email(raw):
    email = json.loads(raw)
    limits = {'to': 254, 'subject': 500, 'body': 20000}
    if not isinstance(email, dict) or email.keys() != limits.keys() or any(
        not isinstance(email[key], str) or len(email[key]) > limit for key, limit in limits.items()
    ):
        raise ValueError('Provide a valid email draft.')
    return email


@require_http_methods(['GET', 'POST'])
def job_documents(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Sign in required.'}, status=401)
    job = get_object_or_404(Job.objects.select_related('source_bid'), pk=pk, owner=request.user)
    if request.method == 'GET':
        return JsonResponse({
            'hasAgreement': bool(job.source_bid.agreement),
            'documents': [serialize_document(document) for document in job.documents.order_by('-pk')],
        })
    if job.status in ['Complete', 'Deleted']:
        return JsonResponse({'error': 'Archived jobs are read-only.'}, status=409)
    try:
        email = read_email(request.POST.get('email', ''))
    except ValueError:
        return JsonResponse({'error': 'Provide a valid email draft.'}, status=400)
    pdf = request.FILES.get('pdf')
    if not pdf or pdf.size > 10 * 1024 * 1024 or pdf.read(5) != b'%PDF-':
        return JsonResponse({'error': 'Upload a PDF smaller than 10 MB.'}, status=400)
    pdf.seek(0)
    pdf.name = f'{uuid4().hex}.pdf'
    document = job.documents.create(pdf=pdf, email=email)
    return JsonResponse(serialize_document(document), status=201)


@require_http_methods(['GET', 'PATCH'])
def job_document(request, pk, document_id):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Sign in required.'}, status=401)
    document = get_object_or_404(JobDocument.objects.select_related('job'), pk=document_id, job_id=pk, job__owner=request.user)
    if request.method == 'PATCH':
        if document.job.status in ['Complete', 'Deleted']:
            return JsonResponse({'error': 'Archived jobs are read-only.'}, status=409)
        try:
            document.email = read_email(request.body)
        except (ValueError, UnicodeDecodeError):
            return JsonResponse({'error': 'Provide a valid email draft.'}, status=400)
        document.save(update_fields=['email'])
        return JsonResponse(serialize_document(document))
    try:
        return FileResponse(document.pdf.open('rb'), content_type='application/pdf',
                            filename=f'JOB-{pk:06d}-inspection-request-{document_id}.pdf')
    except FileNotFoundError:
        return JsonResponse({'error': 'The saved PDF is unavailable.'}, status=404)


@require_http_methods(['GET'])
def job_agreement(request, pk):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Sign in required.'}, status=401)
    job = get_object_or_404(Job.objects.select_related('source_bid'), pk=pk, owner=request.user)
    bid = job.source_bid
    if bid.agreement:
        try:
            return FileResponse(bid.agreement.open('rb'), content_type='application/pdf',
                                filename=f'{bid.referenceNumber}-engagement-agreement.pdf')
        except FileNotFoundError:
            pass
    return JsonResponse({'error': 'The saved engagement agreement is unavailable.'}, status=404)
