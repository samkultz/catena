import json
import re
from pathlib import Path

from flask import Flask, render_template
from markupsafe import Markup, escape

app = Flask(__name__)

base_files_DIR = Path("utils/base_files")
INLINE_MARKDOWN_RE = re.compile(r"(\*\*|__|~~)(.+?)\1", re.DOTALL)
INLINE_MARKDOWN_TAGS = {
    "**": "strong",
    "__": "em",
    "~~": "s",
}


@app.template_filter("inline_markdown")
def inline_markdown(text):
    if text is None:
        return ""

    parts = []
    last_index = 0

    for match in INLINE_MARKDOWN_RE.finditer(str(text)):
        tag = INLINE_MARKDOWN_TAGS[match.group(1)]

        parts.append(escape(str(text)[last_index:match.start()]))
        parts.append(Markup(f"<{tag}>"))
        parts.append(escape(match.group(2)))
        parts.append(Markup(f"</{tag}>"))
        last_index = match.end()

    parts.append(escape(str(text)[last_index:]))

    return Markup("").join(parts)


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


def normalize_markdown_line(line):
    return line.replace("\\p", "\n").replace("\\n", "\n").replace("\\t", "\t")


def parse_line_metadata(line):
    try:
        metadata = json.loads(line.strip())
    except json.JSONDecodeError:
        return None

    if not isinstance(metadata, dict):
        return None

    return metadata


def load_comments(module_dir, document_stem):
    path = module_dir / f"comments.{document_stem}.json"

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
    pending_line_metadata = None

    for n, raw_line in enumerate(raw_lines, start=1):
        if metadata_line_index is not None and n == metadata_line_index + 1:
            continue

        line = raw_line.rstrip("\n")

        if not line.strip():
            continue

        line_metadata = parse_line_metadata(line)

        if line_metadata is not None:
            pending_line_metadata = line_metadata
            continue

        expanded = normalize_markdown_line(line).expandtabs(4)
        leading_spaces = len(expanded) - len(expanded.lstrip(" "))
        indent = leading_spaces // 4
        collection = pending_line_metadata.get("reuniao") if pending_line_metadata else None

        items.append({
            "line_number": n,
            "text": expanded.strip(),
            "search_text": expanded.strip().lower(),
            "indent": indent,
            "metadata": pending_line_metadata or {},
            "collection": collection,
            "comments": comments.get(n, []),
        })
        pending_line_metadata = None

    return items


def load_module(module_dir):
    documents = []
    collection_names = []

    for path in sorted(module_dir.glob("*.md"), key=lambda item: item.stem.lower()):
        raw_lines, metadata, metadata_line_index = read_markdown_with_metadata(path)
        raw_comments, comments = load_comments(module_dir, path.stem)

        lines = parse_lines(raw_lines, comments, metadata_line_index)

        for line in lines:
            collection = line.get("collection")

            if collection and collection not in collection_names:
                collection_names.append(collection)

        for item in raw_comments:
            collection = item.get("collection", "Uncategorized")

            if collection not in collection_names:
                collection_names.append(collection)

        documents.append({
            "slug": path.stem,
            "name": metadata_name(metadata, path.stem),
            "lines": lines,
        })

    return documents, collection_names


def module_name(module_dir):
    return module_dir.name.replace("_", " ").title()


def load_modules():
    modules = []

    for module_dir in sorted(base_files_DIR.iterdir(), key=lambda item: item.name.lower()):
        if not module_dir.is_dir():
            continue

        documents, collections = load_module(module_dir)

        modules.append({
            "slug": module_dir.name,
            "name": module_name(module_dir),
            "documents": documents,
            "collections": collections,
        })

    return modules


@app.route("/")
def home():
    modules = load_modules()
    return render_template("index.html", modules=modules)


if __name__ == "__main__":
    app.run(debug=True)
