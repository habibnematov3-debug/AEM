"""Signed image uploads to Supabase Storage.

The browser never holds a storage key. A signed-in user asks this API for a
one-time upload URL; the server checks the file type and size, then asks
Supabase (with the secret key kept on the server) for a signed upload URL.
The browser PUTs the file to that URL and stores the public URL it gets back.
"""
import json
import secrets
import urllib.error
import urllib.request

from django.conf import settings

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
}
UPLOAD_KINDS = ('profile', 'event')


class ImageUploadError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.status_code = status_code


def image_uploads_configured():
    return bool(settings.AEM_SUPABASE_URL and settings.AEM_SUPABASE_SERVICE_KEY)


def _request_signed_upload(object_path):
    base_url = settings.AEM_SUPABASE_URL.rstrip('/')
    bucket = settings.AEM_STORAGE_BUCKET
    key = settings.AEM_SUPABASE_SERVICE_KEY
    request = urllib.request.Request(
        f'{base_url}/storage/v1/object/upload/sign/{bucket}/{object_path}',
        data=b'{}',
        method='POST',
        headers={
            'Authorization': f'Bearer {key}',
            'apikey': key,
            'Content-Type': 'application/json',
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            payload = json.loads(response.read().decode('utf-8') or '{}')
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise ImageUploadError('Image storage is not reachable right now. Please try again.', 503) from exc

    signed_path = payload.get('url') or payload.get('signedURL') or ''
    if not signed_path:
        raise ImageUploadError('Image storage did not accept the upload. Please try again.', 503)
    return f'{base_url}/storage/v1{signed_path}'


def create_signed_image_upload(user, *, kind, content_type, size):
    if not image_uploads_configured():
        raise ImageUploadError('Image uploads are not configured yet.', 503)

    if kind not in UPLOAD_KINDS:
        raise ImageUploadError('Unknown upload type.')

    extension = ALLOWED_IMAGE_TYPES.get((content_type or '').lower())
    if extension is None:
        raise ImageUploadError('Please choose a JPG, PNG, WEBP or GIF image.')

    try:
        size = int(size)
    except (TypeError, ValueError):
        raise ImageUploadError('Missing file size.') from None
    if size <= 0 or size > MAX_IMAGE_BYTES:
        raise ImageUploadError('Please upload an image smaller than 5 MB.')

    object_path = f'{kind}/{user.id}/{secrets.token_hex(12)}.{extension}'
    upload_url = _request_signed_upload(object_path)
    base_url = settings.AEM_SUPABASE_URL.rstrip('/')
    return {
        'upload_url': upload_url,
        'public_url': f'{base_url}/storage/v1/object/public/{settings.AEM_STORAGE_BUCKET}/{object_path}',
    }
