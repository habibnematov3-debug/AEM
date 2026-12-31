"""Files for study groups, kept in a private Supabase bucket.

Uploads work as in image_uploads.py: the browser sends the file straight to a
one-time address. Nobody can open a file by its address alone; the API checks
the person and gives a link that works for a few minutes.
"""
import json
import logging
import re
import secrets
import urllib.error
import urllib.request
from urllib.parse import quote

from django.conf import settings

logger = logging.getLogger(__name__)

MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_FILES_PER_POST = 10
# What people teach with. Left out on purpose: programs, web pages (they could run
# scripts) and video, which would soon fill the storage.
ALLOWED_EXTENSIONS = frozenset(
    (
        'pdf doc docx docm dotx odt rtf txt md pages epub hwp hwpx '
        'xls xlsx xlsm xlsb xltx ods csv tsv numbers '
        'ppt pptx pptm pps ppsx odp key '
        'jpg jpeg png webp gif heic bmp tif tiff '
        'zip rar 7z '
        'mp3 m4a wav '
        'json xml sql py ipynb java c cpp h m mat r sav '
        'dwg dxf skp psd ai'
    ).split(),
)
LINK_SECONDS = 10 * 60
# What a file belongs to: something sent to a group, or a student's homework.
POSTS, ANSWERS = 'posts', 'answers'


class FileStorageError(Exception):
    pass


def files_configured():
    return bool(settings.AEM_SUPABASE_URL and settings.AEM_SUPABASE_SERVICE_KEY)


def get_extension(name):
    extension = str(name).rpartition('.')[2].lower()
    return extension if extension in ALLOWED_EXTENSIONS else ''


def make_path(user, name, folder=POSTS):
    return f'{folder}/{user.id}/{secrets.token_hex(12)}.{get_extension(name)}'


def is_own_path(user, path, folder=POSTS):
    """Only an address `make_path` gave this person; `..` could reach someone else's file."""
    return bool(re.fullmatch(rf'{folder}/{user.id}/[0-9a-f]{{24}}\.[a-z0-9]+', path))


def _storage_request(path, payload, method='POST'):
    key = settings.AEM_SUPABASE_SERVICE_KEY
    request = urllib.request.Request(
        f'{settings.AEM_SUPABASE_URL.rstrip("/")}/storage/v1/{path}',
        data=json.dumps(payload).encode(),
        method=method,
        headers={'Authorization': f'Bearer {key}', 'apikey': key, 'Content-Type': 'application/json'},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return json.loads(response.read().decode('utf-8') or '{}')
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        logger.warning('File storage refused %s: %s', path.split(f'/{settings.AEM_FILES_BUCKET}/')[0], exc)
        raise FileStorageError from exc


def _signed_address(payload):
    signed_path = payload.get('url') or payload.get('signedURL') or ''
    if not signed_path:
        raise FileStorageError
    return f'{settings.AEM_SUPABASE_URL.rstrip("/")}/storage/v1{signed_path}'


def get_upload_url(path):
    return _signed_address(_storage_request(f'object/upload/sign/{settings.AEM_FILES_BUCKET}/{path}', {}))


def get_download_url(path, name):
    payload = _storage_request(f'object/sign/{settings.AEM_FILES_BUCKET}/{path}', {'expiresIn': LINK_SECONDS})
    return f'{_signed_address(payload)}&download={quote(name)}'


def delete_files(paths):
    """Best effort: a file left behind is not reachable for anyone."""
    if not paths or not files_configured():
        return
    try:
        _storage_request(f'object/{settings.AEM_FILES_BUCKET}', {'prefixes': list(paths)}, method='DELETE')
    except FileStorageError:
        logger.warning('Could not delete %s files from storage.', len(paths))
