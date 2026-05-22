import requests
from pathlib import Path

url = "https://se.icalvinus.app/consulta/digestoapi.php"

params = {
    "palavra": "",
    "tipo": "0",
    "ano": "",
    "resolucao": "",
}

headers = {
    "User-Agent": "Mozilla/5.0",
    "Origin": "https://sc.icalvinus.app",
    "Referer": "https://sc.icalvinus.app/",
}
out_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
out = Path(out_path)

with requests.get(url, params=params, headers=headers, stream=True, timeout=60) as r:
    r.raise_for_status()
    r.encoding = r.apparent_encoding or "utf-8"

    with out.open("w", encoding="utf-8", newline="") as f:
        for chunk in r.iter_content(chunk_size=1024 * 1024, decode_unicode=True):
            if chunk:
                f.write(chunk)

print(f"Salvo em: {out.resolve()}")