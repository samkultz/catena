import json
from pathlib import Path

from flask import Flask, render_template

app = Flask(__name__)

base_files_DIR = Path("utils/base_files")


def metadata_name(metadata, fallback):
    if isinstance(metadata, list) and metadata and isinstance(metadata[0], dict):
        name = metadata[0].get("name")
    elif isinstance(metadata, dict):
        name = metadata.get("name")
    else:
        name = None

    return name or fallback.replace("_", " ").title()


def read_markdown_with_metadata(path):
    with path.open("r", encoding="utf-8") as f:
        raw_lines = f.readlines()

    metadata = {}
    metadata_line_index = None

    for index in range(len(raw_lines) - 1, -1, -1):
        stripped = raw_lines[index].strip()

        if not stripped:
            continue

        try:
            metadata = json.loads(stripped)
            metadata_line_index = index
        except json.JSONDecodeError:
            metadata = {}

        break

    return raw_lines, metadata, metadata_line_index


def load_comments(document_stem):
    path = base_files_DIR / f"comments.{document_stem}.json"

    if not path.exists():
        return [], {}

    with path.open("r", encoding="utf-8") as f:
        raw_comments = json.load(f)

    comments = {}

    for item in raw_comments:
        line_number = item.get("n")

        if line_number is None:
            continue

        line_comments = comments.setdefault(int(line_number), [])
        line_comments.append({
            "comment": item.get("comment", ""),
            "collection": item.get("collection", "Uncategorized"),
        })

    return raw_comments, comments


def parse_lines(raw_lines, comments, metadata_line_index=None):
    items = []

    for n, raw_line in enumerate(raw_lines, start=1):
        if metadata_line_index is not None and n == metadata_line_index + 1:
            continue

        line = raw_line.rstrip("\n")

        if not line.strip():
            continue

        expanded = line.expandtabs(4)
        leading_spaces = len(expanded) - len(expanded.lstrip(" "))
        indent = leading_spaces // 4

        items.append({
            "line_number": n,
            "text": expanded.strip(),
            "search_text": expanded.strip().lower(),
            "indent": indent,
            "comments": comments.get(n, []),
        })

    return items


def load_documents():
    documents = []
    collection_names = []

    for path in sorted(base_files_DIR.glob("*.md"), key=lambda item: item.stem.lower()):
        raw_lines, metadata, metadata_line_index = read_markdown_with_metadata(path)
        raw_comments, comments = load_comments(path.stem)

        for item in raw_comments:
            collection = item.get("collection", "Uncategorized")

            if collection not in collection_names:
                collection_names.append(collection)

        documents.append({
            "slug": path.stem,
            "name": metadata_name(metadata, path.stem),
            "lines": parse_lines(raw_lines, comments, metadata_line_index),
        })

    return documents, collection_names


@app.route("/")
def home():
    documents, collections = load_documents()
    return render_template("index.html", documents=documents, collections=collections)


if __name__ == "__main__":
    app.run(debug=True)
