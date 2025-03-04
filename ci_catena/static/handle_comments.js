document.addEventListener("DOMContentLoaded", function () {
    const comments = JSON.parse(document.getElementById("comments-json").textContent);
    const maxCommentCap = 4;
    const categoryColors = {
        "Historical": "rgb(116, 163, 197)",
        "Onésio": "rgb(189, 87, 87)",
        "Theological": "rgb(116, 60, 116)",
        "default": "rgb(94, 145, 86)"
    };

    let openCommentBox = null;
    let lastClickedWord = null; // Track last clicked word for toggling

    document.querySelectorAll(".word").forEach(word => {
        const line = parseInt(word.getAttribute("data-line"));
        const wordPos = parseInt(word.getAttribute("data-word"));

        let matchedComments = comments.filter(comment => {
            if (comment.line_start === comment.line_end) {
                return comment.line_start === line && wordPos >= comment.word_start && wordPos <= comment.word_end;
            } else {
                return (
                    (line === comment.line_start && wordPos >= comment.word_start) ||
                    (line === comment.line_end && wordPos <= comment.word_end) ||
                    (line > comment.line_start && line < comment.line_end)
                );
            }
        });

        if (matchedComments.length > 0) {
            let totalCount = matchedComments.reduce((acc, cur) => acc + (cur.comment_count || 1), 0);
            let factor = Math.min(totalCount, maxCommentCap) / maxCommentCap;
            let category = matchedComments[0].category;
            let baseColor = categoryColors[category] || categoryColors["default"];
            let colorString = baseColor.replace("rgb", "rgba").replace(")", `, ${factor})`);

            word.classList.add("has-comment");
            word.style.backgroundColor = colorString;

            word.addEventListener("click", function (event) {
                event.stopPropagation();

                // Toggle logic
                if (openCommentBox && lastClickedWord === this) {
                    openCommentBox.remove();
                    openCommentBox = null;
                    lastClickedWord = null;
                    return;
                }

                // Remove existing comment boxes
                document.querySelectorAll(".comment-box").forEach(box => box.remove());

                const lastWordSelector = `.md-line[data-line="${matchedComments[0].line_end}"] .word[data-word="${matchedComments[0].word_end}"]`;
                const lastWord = document.querySelector(lastWordSelector) || this;

                matchedComments.forEach(comment => {
                    let box = document.createElement("div");
                    box.className = "comment-box inline-comment";
                    box.style.display = "block";
                    box.innerHTML = `<strong>${comment.category}</strong>: ${comment.content}`;

                    lastWord.insertAdjacentElement("afterend", box);
                    openCommentBox = box;
                    lastClickedWord = this;
                });
            });
        }
    });
});
