"""인증 E2E 전용 서버. 마이그레이션과 요청은 같은 임시 DB를 사용한다."""
import os
import secrets
import tempfile
import time
from unittest.mock import patch
import sys
from pathlib import Path
from wsgiref.simple_server import make_server

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
database = tempfile.TemporaryDirectory()
test_db = str(Path(database.name) / "e2e.sqlite3")
os.environ.update(
    DJANGO_SETTINGS_MODULE="startfit.settings",
    GMS_API_KEY="",
    DJANGO_SQLITE_PATH=test_db,
    DJANGO_SECRET_KEY=secrets.token_urlsafe(48),
    DJANGO_ALLOWED_HOSTS="127.0.0.1",
)

from django.core.management import call_command
from django.core.wsgi import get_wsgi_application
from django.conf import settings

if __name__ == "__main__":
    application = get_wsgi_application()
    if settings.DATABASES["default"]["NAME"] != test_db:
        raise RuntimeError("Expected an isolated temporary database")
    call_command("migrate", interactive=False, verbosity=0)
    with make_server("127.0.0.1", 45800, application) as server:
        def offline_evidence(version):
            # Leave time to navigate while exercising the real worker and DB without external calls.
            time.sleep(4)
            return None

        with patch("analyses.services.orchestrator.fetch_external_evidence", offline_evidence):
            server.serve_forever()
