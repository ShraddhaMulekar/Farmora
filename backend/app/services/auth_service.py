from firebase_admin import auth as firebase_auth


async def email_exists(email: str) -> bool:
    try:
        firebase_auth.get_user_by_email(email)
        return True
    except firebase_auth.UserNotFoundError:
        return False
