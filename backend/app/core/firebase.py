import json
import logging

import firebase_admin
from firebase_admin import credentials

from app.core.config import settings

logger = logging.getLogger(__name__)


def initialize_firebase() -> None:
    try:
        firebase_admin.get_app()
        return
    except ValueError:
        pass

    try:
        # A raw JSON service account (e.g. from a FIREBASE_CREDENTIALS_JSON
        # secret in containerized deployments) takes priority over a file
        # path, since deployed environments shouldn't need the key baked
        # into the image or a mounted volume.
        if settings.firebase_credentials_json:
            cred = credentials.Certificate(json.loads(settings.firebase_credentials_json))
        else:
            cred = credentials.Certificate(settings.firebase_credentials_path)
        firebase_admin.initialize_app(cred)
    except Exception:
        logger.warning(
            "Firebase Admin SDK not initialized (no valid service account "
            "found via FIREBASE_CREDENTIALS_JSON or FIREBASE_CREDENTIALS_PATH "
            "='%s'). Set one of these in .env once you've downloaded a key - "
            "see the README. /health/firebase will report this until then.",
            settings.firebase_credentials_path,
        )
