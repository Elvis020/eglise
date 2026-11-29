from pathlib import Path

from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas


OUTPUT = Path("output/pdf/eglise-stakeholder-overview.pdf")
PAGE_W, PAGE_H = A4
MARGIN = 52

INK = HexColor("#20211F")
MUTED = HexColor("#656862")
GREEN = HexColor("#315B48")
PALE_GREEN = HexColor("#E8F0EA")
WARM = HexColor("#F6F3ED")
LINE = HexColor("#D9D8D2")
WHITE = white


def wrap(text, font, size, width):
    words = text.split()
    lines, line = [], ""
    for word in words:
        candidate = f"{line} {word}".strip()
        if stringWidth(candidate, font, size) <= width:
            line = candidate
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def paragraph(c, text, x, y, width, size=11, leading=16, color=INK, font="Helvetica"):
    c.setFont(font, size)
    c.setFillColor(color)
    for line in wrap(text, font, size, width):
        c.drawString(x, y, line)
        y -= leading
    return y


def heading(c, label, title, subtitle=None):
    c.setFillColor(GREEN)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(MARGIN, PAGE_H - 52, label.upper())
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 28)
    c.drawString(MARGIN, PAGE_H - 89, title)
    if subtitle:
        paragraph(c, subtitle, MARGIN, PAGE_H - 115, PAGE_W - 2 * MARGIN, 11, 16, MUTED)


def footer(c, page):
    c.setStrokeColor(LINE)
    c.line(MARGIN, 35, PAGE_W - MARGIN, 35)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8)
    c.drawString(MARGIN, 20, "Eglise product overview")
    c.drawRightString(PAGE_W - MARGIN, 20, f"{page} of 6")


def pill(c, text, x, y, fill=PALE_GREEN, text_color=GREEN):
    w = stringWidth(text, "Helvetica-Bold", 9) + 20
    c.setFillColor(fill)
    c.roundRect(x, y, w, 22, 11, fill=1, stroke=0)
    c.setFillColor(text_color)
    c.setFont("Helvetica-Bold", 9)
    c.drawCentredString(x + w / 2, y + 7, text)
    return w


def card(c, title, text, x, y, w, h, accent=GREEN):
    c.setFillColor(WHITE)
    c.setStrokeColor(LINE)
    c.roundRect(x, y, w, h, 10, fill=1, stroke=1)
    c.setFillColor(accent)
    c.roundRect(x, y + h - 6, w, 6, 10, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(x + 18, y + h - 31, title)
    paragraph(c, text, x + 18, y + h - 54, w - 36, 10, 14, MUTED)


def box(c, label, text, x, y, w, h, fill):
    c.setFillColor(fill)
    c.roundRect(x, y, w, h, 10, fill=1, stroke=0)
    c.setFillColor(GREEN)
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(x + w / 2, y + h - 28, label)
    c.setFillColor(INK)
    lines = wrap(text, "Helvetica", 9.5, w - 26)
    baseline = y + h - 49
    for line in lines:
        c.drawCentredString(x + w / 2, baseline, line)
        baseline -= 13


def cover(c):
    c.setFillColor(WARM)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    c.setFillColor(GREEN)
    c.rect(0, 0, 17, PAGE_H, fill=1, stroke=0)
    pill(c, "PRODUCT OVERVIEW", MARGIN, PAGE_H - 94)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 38)
    c.drawString(MARGIN, PAGE_H - 167, "Eglise")
    c.setFont("Helvetica", 22)
    c.drawString(MARGIN, PAGE_H - 203, "A clearer way to care for")
    c.drawString(MARGIN, PAGE_H - 232, "people and run church life")
    paragraph(
        c,
        "Eglise is a planned church administration system for keeping trusted people records, recording Sunday attendance, and supporting better leadership conversations.",
        MARGIN,
        PAGE_H - 298,
        385,
        13,
        20,
        MUTED,
    )
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(MARGIN, 118, "Purpose")
    paragraph(c, "A shared, non-technical picture of what the first release is intended to achieve.", MARGIN, 98, 360, 10, 15, MUTED)
    c.setFillColor(GREEN)
    c.circle(PAGE_W - 104, 141, 63, fill=1, stroke=0)
    c.setFillColor(WHITE)
    c.setFont("Helvetica-Bold", 13)
    c.drawCentredString(PAGE_W - 104, 147, "ONE SHARED")
    c.drawCentredString(PAGE_W - 104, 129, "CHURCH RECORD")


def page_two(c):
    heading(c, "The need", "Why Eglise matters", "The goal is not more technology. It is a reliable shared picture of people and church life.")
    card(c, "Today", "Important information can be spread across paper, memory, and separate spreadsheets. It takes effort to reconcile records and answer simple questions with confidence.", MARGIN, 432, 238, 150, HexColor("#9A7251"))
    card(c, "With Eglise", "Approved staff work from one trusted record. They can find people, record attendance, correct mistakes, and prepare consistent reports for leadership conversations.", MARGIN + 258, 432, 238, 150)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 17)
    c.drawString(MARGIN, 365, "What better information makes possible")
    items = [
        ("Recognise people", "Find a visitor or member without searching across several files."),
        ("Understand participation", "See recorded attendance across Sunday services and spot returning visitors."),
        ("Support responsible care", "Give pastors and leaders a dependable basis for discussion and follow-up."),
        ("Protect private information", "Give sensitive finance and welfare information only to staff who need it."),
    ]
    y = 320
    for title, text in items:
        c.setFillColor(GREEN)
        c.circle(MARGIN + 6, y + 2, 5, fill=1, stroke=0)
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 11)
        c.drawString(MARGIN + 23, y, title)
        paragraph(c, text, MARGIN + 23, y - 17, 455, 10, 14, MUTED)
        y -= 64
    footer(c, 2)


def page_three(c):
    heading(c, "The first release", "What Eglise will do", "The initial release focuses on the church administration work that must be dependable before wider ministry features are added.")
    cards = [
        ("People records", "Add people one at a time or from existing spreadsheets. Keep membership history and contact details together."),
        ("Sunday attendance", "Open a service, find a person, and record their presence. Attendance totals are calculated from check-ins."),
        ("Clear reporting", "Prepare attendance, visitor return, membership, and retention reports for leadership review."),
        ("Restricted finance and welfare", "Maintain tithes, welfare contributions, and assistance with access limited to authorised staff."),
    ]
    positions = [(MARGIN, 448), (MARGIN + 258, 448), (MARGIN, 258), (MARGIN + 258, 258)]
    for (title, text), (x, y) in zip(cards, positions):
        card(c, title, text, x, y, 238, 154)
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Oblique", 10)
    c.drawString(MARGIN, 191, "The first release is designed for one church pilot. It is a foundation, not every future feature at once.")
    footer(c, 3)


def page_four(c):
    heading(c, "A Sunday at a glance", "A simple service-day flow", "The check-in experience should be quick enough for a phone or tablet, while detailed administration remains comfortable on a desktop.")
    y, w, h, gap = 398, 112, 112, 17
    x_positions = [MARGIN + i * (w + gap) for i in range(4)]
    steps = [
        ("1. Prepare", "Staff open the planned Sunday service."),
        ("2. Find", "Search for the person by name or contact details."),
        ("3. Check in", "Mark the person present. The same service is not counted twice."),
        ("4. Review", "The total updates automatically. Approved staff can correct a mistake."),
    ]
    for index, ((title, text), x) in enumerate(zip(steps, x_positions)):
        box(c, title, text, x, y, w, h, PALE_GREEN if index % 2 == 0 else WARM)
        if index < 3:
            c.setStrokeColor(GREEN)
            c.setLineWidth(1.4)
            c.line(x + w + 4, y + h / 2, x + w + gap - 4, y + h / 2)
            c.line(x + w + gap - 10, y + h / 2 + 4, x + w + gap - 4, y + h / 2)
            c.line(x + w + gap - 10, y + h / 2 - 4, x + w + gap - 4, y + h / 2)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 17)
    c.drawString(MARGIN, 317, "What leaders receive")
    paragraph(c, "Administrators can bring a clear report to pastors and leaders: recorded attendance, visitor return, membership recognition, and longer-term retention. The report explains what it measures, so discussion starts with a shared understanding.", MARGIN, 288, 500, 11, 17, MUTED)
    c.setFillColor(PALE_GREEN)
    c.roundRect(MARGIN, 170, 496, 70, 10, fill=1, stroke=0)
    c.setFillColor(GREEN)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(MARGIN + 20, 211, "Designed for the real setting")
    paragraph(c, "Service-day check-in will be responsive for phones and tablets and designed to remain practical on ordinary 3G connections.", MARGIN + 20, 190, 448, 10, 14, INK)
    footer(c, 4)


def page_five(c):
    heading(c, "Trust and care", "How information is handled", "Eglise is intended to make records more useful without making private information more widely visible.")
    items = [
        ("Appropriate access", "People see the information needed for their responsibilities. A leadership role alone does not grant access to private details."),
        ("Financial privacy", "Pastors see financial totals for discussion. Individual tithes, welfare contributions, and assistance remain available only to authorised finance or welfare staff."),
        ("A trustworthy history", "Important changes such as attendance corrections and membership recognition are recorded, so reports can be understood and reviewed."),
        ("Careful migration", "Existing spreadsheets will be reviewed before import. Staff can check what will be added, what needs correction, and how results reconcile with the original file."),
    ]
    y = 475
    for index, (title, text) in enumerate(items):
        fill = PALE_GREEN if index % 2 == 0 else WARM
        c.setFillColor(fill)
        c.roundRect(MARGIN, y - 52, 496, 74, 8, fill=1, stroke=0)
        c.setFillColor(GREEN)
        c.setFont("Helvetica-Bold", 12)
        c.drawString(MARGIN + 18, y, title)
        paragraph(c, text, MARGIN + 18, y - 18, 455, 10, 14, INK)
        y -= 94
    footer(c, 5)


def page_six(c):
    heading(c, "What comes next", "A deliberate path to a useful pilot", "Eglise remains in product discovery. Development begins only once the real workflows and remaining decisions have been confirmed.")
    stages = [
        ("1", "Review real records", "Look at anonymised examples of existing spreadsheets and agree how their information should be handled."),
        ("2", "Confirm the working day", "Agree Sunday services, devices, staff roles, permissions, and what happens when connectivity is poor."),
        ("3", "Prototype the key screens", "Test desktop administration and mobile check-in layouts with the people who will use them."),
        ("4", "Run a church pilot", "Use the first release with real staff, reconcile reports, and improve from practical feedback."),
    ]
    y = 477
    for number, title, text in stages:
        c.setFillColor(GREEN)
        c.circle(MARGIN + 17, y, 17, fill=1, stroke=0)
        c.setFillColor(WHITE)
        c.setFont("Helvetica-Bold", 12)
        c.drawCentredString(MARGIN + 17, y - 4, number)
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 13)
        c.drawString(MARGIN + 52, y + 4, title)
        paragraph(c, text, MARGIN + 52, y - 15, 425, 10, 14, MUTED)
        y -= 90
    c.setFillColor(WARM)
    c.roundRect(MARGIN, 109, 496, 62, 10, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(MARGIN + 18, 145, "What we need from the church now")
    paragraph(c, "An anonymised sample spreadsheet, a proposed Sunday service schedule, likely devices, and the initial staff roles.", MARGIN + 18, 125, 450, 10, 14, MUTED)
    footer(c, 6)


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(OUTPUT), pagesize=A4, pageCompression=1)
    c.setTitle("Eglise Product Overview")
    cover(c)
    c.showPage()
    page_two(c)
    c.showPage()
    page_three(c)
    c.showPage()
    page_four(c)
    c.showPage()
    page_five(c)
    c.showPage()
    page_six(c)
    c.save()


if __name__ == "__main__":
    main()
