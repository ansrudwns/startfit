import re

_CONTACT = re.compile(
    r"[\w.+-]+@[\w.-]+\.\w+|(?:\+82[- .]?|0)\d{1,2}[- .]?\d{3,4}[- .]?\d{4}"
    r"|\b\d{6}[- ]?[1-8]\d{6}\b|https?://\S+", re.I
)


def mask_contacts(text):
    return _CONTACT.sub("[비공개]", text)
