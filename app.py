from flask import Flask, render_template
import json

app = Flask(__name__)

with open("base_files/comments.ci_ipb.json", "r", encoding="utf-8") as f:
    raw_comments = json.load(f)

comments = {}

for item in raw_comments:
    line_comments = comments.setdefault(item["n"], [])
    line_comments.append({
        "comment": item["comment"],
        "collection": item.get("collection", "Uncategorized"),
    })

collections = list(dict.fromkeys(item.get("collection", "Uncategorized") for item in raw_comments))

def parse_lines(path):
    items = []

    with open(path, "r", encoding="utf-8") as f:
        for n, raw_line in enumerate(f, start=1):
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

@app.route("/")
def home():
    lines = parse_lines("base_files/ci_ipb.md")
    return render_template("index.html", lines=lines, collections=collections)

if __name__ == "__main__":
    app.run(debug=True)
