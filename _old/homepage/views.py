import markdown
import json
from django.shortcuts import render

def render_markdown(request):
    # Load Markdown files
    with open('homepage/other/ci_ipb_info.md', 'r', encoding='utf-8') as f:
        lines = f.readlines()
    with open('homepage/other/utils/base_files/ci_ipb.md', 'r', encoding='utf-8') as f:
        ci_ipb_styled = f.readlines()
    with open('ci_catena/static/utils/base_files/comments.ci_ipb.json', 'r', encoding='utf-8') as f:
        comments_data = json.load(f)

    # Extract indentation levels from ci_ipb_styled
    indentation_map = {i + 1: len(line) - len(line.lstrip('\t')) for i, line in enumerate(ci_ipb_styled)}

    wrapped_lines = []

    for i, (line_stripped, line_complex) in enumerate(zip(lines, ci_ipb_styled), start=1):
        line_stripped = line_stripped.rstrip()  # Remove trailing newline characters

        # Retrieve indentation level from ci_ipb_styled
        indent_level = indentation_map.get(i, 0)  # Default to 0 if no indent found
        indent_factor = 20
        indent_px = indent_level * indent_factor  # Convert tab level to pixels for consistent indentation

        # Check if the line starts with '#' (Markdown heading)
        if line_complex.startswith("#"):
            hash_count = len(line_complex) - len(line_complex.lstrip("#"))  # Count '#' symbols at the start
            text_part = line_complex.lstrip("#").strip()  # Remove '#' and trim spaces
            
            # Split into words and wrap them in spans
            words = text_part.split(" ")
            wrapped_words = [f'<span class="word" data-line="{i}" data-word="{j}">{word} </span>' for j, word in enumerate(words, start=1)]
            wrapped_line = f'<h{hash_count} class="md-line" data-line="{i}" style="padding-left: {indent_px}px;">{"".join(wrapped_words)}</h{hash_count}>'
        else:
            # Process normal paragraph text
            words = line_stripped.split(" ")  
            wrapped_words = [
                f'<span class="word" data-line="{i}" data-word="{j}"'
                + (f' style="margin-left: {indent_px}px;"' if j == 1 else "")
                + f'>{word} </span>'
                for j, word in enumerate(words, start=1)
            ]

            wrapped_line = f'<span class="md-line" data-line="{i}">{"".join(wrapped_words)}</span><br>'

        wrapped_lines.append(wrapped_line)

    # Join processed lines
    content = "\n".join(wrapped_lines)

    return render(request, 'ci.html', {
        'content': content,
        'comments_json': json.dumps(comments_data)
    })
