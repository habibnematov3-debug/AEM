"""Endpoints triggered by Vercel Schedules (see backend/vercel.json).

Vercel sends ``Authorization: Bearer <CRON_SECRET>`` with every scheduled
request; anything else is rejected. These replace running the
``send_event_reminders`` and ``process_scheduled_broadcasts`` management
commands by hand.
"""

import hmac
import logging

from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .broadcast_ops import process_due_scheduled_broadcasts
from .notifications import dispatch_due_event_reminders
from .surveys import run_daily
from .timetable import refresh_timetables

logger = logging.getLogger(__name__)


def _is_authorized(request):
    secret = getattr(settings, 'CRON_SECRET', '')
    header = request.headers.get('Authorization', '')
    return bool(secret) and hmac.compare_digest(header, f'Bearer {secret}')


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def send_event_reminders_cron(request):
    if not _is_authorized(request):
        return JsonResponse({'detail': 'Unauthorized'}, status=401)

    sent_count = dispatch_due_event_reminders(hours_ahead=24)
    logger.info('Scheduled event reminders sent: %s', sent_count)

    # The same hourly job renews the timetable, so that no visitor waits for EduPage.
    try:
        refresh_timetables()
    except Exception as exc:  # the site keeps using the copy it has
        logger.warning('The timetable was not renewed: %r', exc)
    return JsonResponse({'sent_count': sent_count})


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def process_scheduled_broadcasts_cron(request):
    if not _is_authorized(request):
        return JsonResponse({'detail': 'Unauthorized'}, status=401)

    processed = process_due_scheduled_broadcasts()
    logger.info('Scheduled broadcasts processed: %s', processed)
    return JsonResponse({'processed': processed})


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def run_surveys_cron(request):
    """Reminds students of surveys about to close, and ends those that are over."""
    if not _is_authorized(request):
        return JsonResponse({'detail': 'Unauthorized'}, status=401)

    result = run_daily()
    logger.info('Surveys: %s', result)
    return JsonResponse(result)
