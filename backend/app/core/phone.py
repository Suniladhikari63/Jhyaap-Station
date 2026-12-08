import re


_NEPAL_MOBILE_PHONE = re.compile(r"^(97|98)\d{8}$")


def normalize_nepal_phone(phone_number: str) -> str:
    digits = re.sub(r"\D", "", phone_number)
    if digits.startswith("977") and len(digits) == 13:
        digits = digits[3:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]

    if not _NEPAL_MOBILE_PHONE.fullmatch(digits):
        raise ValueError("Enter a valid Nepali mobile number (e.g. 98XXXXXXXX)")
    return digits
