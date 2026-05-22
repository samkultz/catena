import urllib.parse
import re


def decode_string(encoded_string, removeTags=True):
    """
    Decodes a URL-encoded string, fixes encoding issues, and optionally removes tagged content.
    """

    # URL decode first
    url_decoded = urllib.parse.unquote(encoded_string)

    # Try common mojibake repair path
    try:
        decoded = url_decoded.encode('latin1').decode('utf-8')
    except (UnicodeEncodeError, UnicodeDecodeError):
        # If it is already properly decoded, keep original
        decoded = url_decoded

    if removeTags:
        decoded = re.sub(r'\?.*?\?', ' ', decoded)

    return decoded