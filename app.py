import json
import re
from pathlib import Path

from flask import Flask, render_template
from markupsafe import Markup, escape

PROJECT_DIR = Path(__file__).resolve().parent

app = Flask(__name__)

base_files_DIR = PROJECT_DIR / "utils" / "base_files"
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


def search_result_header(text):
    first_line = text.split("\n", 1)[0].strip()

    if "\n" in text:
        return first_line

    first_marker_index = text.find("**")

    if first_marker_index < 0:
        return first_line

    second_marker_index = text.find("**", first_marker_index + 2)

    if second_marker_index < 0:
        return first_line

    return text[:second_marker_index + 2].strip()


def parse_line_metadata(line):
    try:
        metadata = json.loads(line.strip())
    except json.JSONDecodeError:
        return None

    if not isinstance(metadata, dict):
        return None

    return metadata


def parse_json_metadata_line(line):
    try:
        return json.loads(line.strip())
    except json.JSONDecodeError:
        return None


def metadata_year(metadata):
    if not metadata:
        return None

    try:
        return int(metadata.get("ano"))
    except (TypeError, ValueError):
        return None


def metadata_collections(metadata):
    if not metadata:
        return []

    collections = []
    reuniao = metadata.get("reuniao")
    tags = metadata.get("tags", [])

    if reuniao:
        collections.append(str(reuniao))

    if isinstance(tags, str):
        tags = [tags]

    if isinstance(tags, list):
        for tag in tags:
            if tag and str(tag) not in collections:
                collections.append(str(tag))

    return collections


def line_item(line_number, raw_line, comments, pending_line_metadata):
    normalized = normalize_markdown_line(raw_line.rstrip("\n"))
    expanded = normalized.expandtabs(4)
    leading_spaces = len(expanded) - len(expanded.lstrip(" "))
    indent = leading_spaces // 4
    collections = metadata_collections(pending_line_metadata)
    year = metadata_year(pending_line_metadata)

    return {
        "line_number": line_number,
        "text": expanded.strip(),
        "search_text": expanded.strip().lower(),
        "header_text": search_result_header(normalized.strip()),
        "indent": indent,
        "metadata": pending_line_metadata or {},
        "collection": collections[0] if collections else None,
        "collections": collections,
        "year": year,
        "comments": comments.get(line_number, []),
    }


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


def iter_line_items(raw_lines, comments, metadata_line_index=None):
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

        if parse_json_metadata_line(line) is not None:
            pending_line_metadata = None
            continue

        yield line_item(n, raw_line, comments, pending_line_metadata)
        pending_line_metadata = None


def compute_line_children(lines):
    for index, line in enumerate(lines):
        line_indent = line["indent"]
        has_children = False

        for later_line in lines[index + 1:]:
            if later_line["indent"] <= line_indent:
                break
            if later_line["indent"] > line_indent:
                has_children = True

        line["has_children"] = has_children

    return lines


def parse_lines(raw_lines, comments, metadata_line_index=None):
    return compute_line_children(list(iter_line_items(raw_lines, comments, metadata_line_index)))


def collect_line_collections(raw_lines, metadata_line_index=None):
    collections = []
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

        for collection in metadata_collections(pending_line_metadata):
            if collection not in collections:
                collections.append(collection)

        pending_line_metadata = None

    return collections


def collect_line_years(raw_lines, metadata_line_index=None):
    years = []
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

        year = metadata_year(pending_line_metadata)

        if year is not None:
            years.append(year)

        pending_line_metadata = None

    return years


def smooth_area_path(points):
    if not points:
        return "M0 90 L1000 90 Z"

    if len(points) < 3:
        area_points = " ".join(f"L{x} {y}" for x, y in points)
        return f"M0 90 {area_points} L1000 90 Z"

    commands = [f"M0 90 L{points[0][0]} {points[0][1]}"]

    for index in range(len(points) - 1):
        previous_point = points[index - 1] if index > 0 else points[index]
        current_point = points[index]
        next_point = points[index + 1]
        following_point = points[index + 2] if index + 2 < len(points) else next_point

        control_1_x = round(current_point[0] + (next_point[0] - previous_point[0]) / 6, 3)
        control_1_y = round(current_point[1] + (next_point[1] - previous_point[1]) / 6, 3)
        control_2_x = round(next_point[0] - (following_point[0] - current_point[0]) / 6, 3)
        control_2_y = round(next_point[1] - (following_point[1] - current_point[1]) / 6, 3)

        commands.append(
            f"C{control_1_x} {control_1_y} "
            f"{control_2_x} {control_2_y} "
            f"{next_point[0]} {next_point[1]}"
        )

    commands.append("L1000 90 Z")

    return " ".join(commands)


def build_year_filter(year_counts):
    if not year_counts:
        return None

    min_year = min(year_counts)
    max_year = max(year_counts)
    years = list(range(min_year, max_year + 1))
    max_count = max(year_counts.values()) or 1

    if len(years) == 1:
        points = [(0, 12), (1000, 12)]
    else:
        points = []
        for index, year in enumerate(years):
            x = round(index * (1000 / (len(years) - 1)), 3)
            y = round(82 - ((year_counts.get(year, 0) / max_count) * 70), 3)
            points.append((x, y))

    first_decade = ((min_year + 9) // 10) * 10
    decade_ticks = []

    if max_year > min_year:
        for year in range(first_decade, max_year + 1, 10):
            decade_ticks.append({
                "year": year,
                "position": round(((year - min_year) / (max_year - min_year)) * 100, 3),
            })

    return {
        "min": min_year,
        "max": max_year,
        "counts": [{"year": year, "count": year_counts.get(year, 0)} for year in years],
        "decade_ticks": decade_ticks,
        "area_path": smooth_area_path(points),
    }


def load_document(module_dir, path):
    raw_lines, metadata, metadata_line_index = read_markdown_with_metadata(path)
    raw_comments, comments = load_comments(module_dir, path.stem)

    return {
        "slug": path.stem,
        "name": metadata_name(metadata, path.stem),
        "lines": parse_lines(raw_lines, comments, metadata_line_index),
    }, raw_lines, raw_comments, metadata_line_index


def load_module(module_dir):
    documents = []
    collection_names = []
    year_counts = {}

    for path in sorted(module_dir.glob("*.md"), key=lambda item: item.stem.lower()):
        document, raw_lines, raw_comments, metadata_line_index = load_document(module_dir, path)

        for collection in collect_line_collections(raw_lines, metadata_line_index):
            if collection not in collection_names:
                collection_names.append(collection)

        for year in collect_line_years(raw_lines, metadata_line_index):
            year_counts[year] = year_counts.get(year, 0) + 1

        for item in raw_comments:
            collection = item.get("collection", "Uncategorized")

            if collection not in collection_names:
                collection_names.append(collection)

        documents.append(document)

    return documents, collection_names, build_year_filter(year_counts)


def module_name(module_dir):
    return module_dir.name.replace("_", " ").title()


def load_modules():
    modules = []

    for module_dir in sorted(base_files_DIR.iterdir(), key=lambda item: item.name.lower()):
        if not module_dir.is_dir():
            continue

        documents, collections, year_filter = load_module(module_dir)

        modules.append({
            "slug": module_dir.name,
            "name": module_name(module_dir),
            "documents": documents,
            "collections": collections,
            "year_filter": year_filter,
        })

    return modules


@app.route("/")
def home():
    modules = load_modules()
    return render_template("index.html", modules=modules)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=False)