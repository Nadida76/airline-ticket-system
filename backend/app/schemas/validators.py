import re

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")
PHONE_RE = re.compile(r"^[0-9+()\-\s]{7,30}$")
RESERVED_USERNAMES = {"root", "system", "support"}


def validate_username(value: str) -> str:
    normalized = value.strip()
    if not USERNAME_RE.fullmatch(normalized):
        raise ValueError("Имя пользователя может содержать только буквы, цифры, точку, знак подчеркивания и дефис")
    if normalized.lower() in RESERVED_USERNAMES:
        raise ValueError("Это имя пользователя зарезервировано")
    return normalized


def validate_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Пароль должен содержать не менее 8 символов")
    if not re.search(r"[A-Z]", value):
        raise ValueError("Пароль должен содержать хотя бы одну заглавную букву")
    if not re.search(r"[a-z]", value):
        raise ValueError("Пароль должен содержать хотя бы одну строчную букву")
    if not re.search(r"\d", value):
        raise ValueError("Пароль должен содержать хотя бы одну цифру")
    return value


def validate_phone(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not normalized:
        return None
    if not PHONE_RE.fullmatch(normalized):
        raise ValueError("Телефонный номер содержит недопустимые символы")
    return normalized