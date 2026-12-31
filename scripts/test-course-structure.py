"""Check learning routes in rendered HTML. Usage: python scripts/test-course-structure.py [SITE]"""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import sys

SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "_site"
NUMBER = ("number-operations", "fractions-decimals-and-percentages",
          "powers-roots-and-standard-form", "accuracy-and-bounds", "recurring-decimals",
          "percentage-change", "ratio-and-proportion", "mixed-review")


class Lesson(HTMLParser):
    def __init__(self, route):
        super().__init__()
        self.route = route
        self.main = self.in_next = False
        self.hidden = []
        self.hidden_headings = []
        self.escaped_closers = 0
        self.h1 = 0
        self.sections = set()
        self.onward = []
        self.feed((SITE / route.lstrip("/") / "index.html").read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "h1":
            self.h1 += 1
        if tag == "main":
            self.main = True
        if not self.main:
            return
        if tag == "details":
            self.hidden.append("open" not in attrs)
        if tag in ("h2", "h3"):
            section = attrs.get("id")
            self.sections.add(section)
            if any(self.hidden):
                self.hidden_headings.append(section)
            if tag == "h2":
                self.in_next = section == "next-step"
        if tag == "a" and self.in_next and not any(self.hidden):
            path = urlsplit(attrs.get("href", "")).path
            if "/igcse/mathematics/" in path and path.rstrip("/").split("/")[-1] in NUMBER:
                self.onward.append(path)

    def handle_endtag(self, tag):
        if tag == "details" and self.hidden:
            self.hidden.pop()
        if tag == "main":
            self.main = self.in_next = False

    def handle_data(self, value):
        if self.main and ("</details>" in value or "</div>" in value):
            self.escaped_closers += 1


def check():
    for lang in ("/", "/zh/"):
        lesson = Lesson(lang + "alevel/as-chemistry/atomic-structure/")
        required = {"electron-configurations", "ionisation-evidence", "sources"}
        if (lesson.escaped_closers or lesson.hidden_headings or lesson.hidden
                or required - lesson.sections):
            yield f"#01 {lesson.route} hidden {lesson.hidden_headings}, escaped {lesson.escaped_closers}, missing {required - lesson.sections}"
        base = lang + "igcse/mathematics/"
        for current, following in zip(NUMBER, NUMBER[1:]):
            lesson = Lesson(base + current + "/")
            if lesson.onward[:1] != [base + following + "/"]:
                yield f"#19 {lesson.route} next-step goes to {lesson.onward[:1]} instead of {following}"
    for level in ("igcse", "alevel", "zh/igcse", "zh/alevel"):
        for file in sorted((SITE / level).rglob("index.html")):
            # Skip Jekyll redirect stubs that have no lesson content.
            if 'id="content-container"' not in file.read_text(encoding="utf-8"):
                continue
            item = Lesson(file.parent.relative_to(SITE).as_posix())
            if item.h1 != 1:
                yield f"#40 {item.route} has {item.h1} h1 headings"


if __name__ == "__main__":
    problems = list(check())
    if problems:
        sys.exit("\n".join(problems))
    print("Course structure passed: visible chemistry sections, bilingual number routes and single course titles.")
