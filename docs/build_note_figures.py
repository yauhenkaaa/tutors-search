# -*- coding: utf-8 -*-
"""Рисунки пояснительной записки: варианты использования, схема программы, схемы алгоритмов."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / "figures"
FONT_PATH = r"C:\Windows\Fonts\times.ttf"
FONT_BOLD = r"C:\Windows\Fonts\timesbd.ttf"


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_PATH, size)


def wrap(draw, text, fnt, width):
    lines = []
    for paragraph in text.split("\n"):
        words = paragraph.split()
        if not words:
            lines.append("")
            continue
        current = words[0]
        for word in words[1:]:
            trial = f"{current} {word}"
            if draw.textlength(trial, font=fnt) <= width:
                current = trial
            else:
                lines.append(current)
                current = word
        lines.append(current)
    return lines


def center_text(draw, box, text, fnt, fill="black"):
    x0, y0, x1, y1 = box
    lines = wrap(draw, text, fnt, (x1 - x0) - 16)
    heights = [draw.textbbox((0, 0), line, font=fnt)[3] for line in lines]
    gap = 2
    total = sum(heights) + gap * (len(lines) - 1)
    y = y0 + ((y1 - y0) - total) / 2
    for line, height in zip(lines, heights):
        tw = draw.textlength(line, font=fnt)
        draw.text((x0 + ((x1 - x0) - tw) / 2, y), line, font=fnt, fill=fill)
        y += height + gap


def arrow_head(draw, x, y, direction, size=11):
    if direction == "down":
        draw.polygon([(x, y), (x - size, y - size * 1.4), (x + size, y - size * 1.4)], fill="black")
    elif direction == "up":
        draw.polygon([(x, y), (x - size, y + size * 1.4), (x + size, y + size * 1.4)], fill="black")
    elif direction == "right":
        draw.polygon([(x, y), (x - size * 1.4, y - size), (x - size * 1.4, y + size)], fill="black")
    elif direction == "left":
        draw.polygon([(x, y), (x + size * 1.4, y - size), (x + size * 1.4, y + size)], fill="black")


def line_arrow(draw, points, head="down"):
    draw.line(points, fill="black", width=2)
    x, y = points[-1]
    arrow_head(draw, x, y, head)


def terminator(draw, cx, cy, w, h, text, fnt):
    draw.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], radius=h / 2, outline="black", width=2)
    center_text(draw, (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), text, fnt)


def rectangle(draw, cx, cy, w, h, text, fnt):
    draw.rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], outline="black", width=2)
    center_text(draw, (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), text, fnt)


def parallelogram(draw, cx, cy, w, h, text, fnt, skew=22):
    pts = [
        (cx - w / 2 + skew, cy - h / 2),
        (cx + w / 2 + skew, cy - h / 2),
        (cx + w / 2 - skew, cy + h / 2),
        (cx - w / 2 - skew, cy + h / 2),
    ]
    draw.polygon(pts, outline="black")
    draw.line(pts + [pts[0]], fill="black", width=2)
    center_text(draw, (cx - w / 2 + skew, cy - h / 2, cx + w / 2 - skew, cy + h / 2), text, fnt)


def diamond(draw, cx, cy, w, h, text, fnt):
    pts = [(cx, cy - h / 2), (cx + w / 2, cy), (cx, cy + h / 2), (cx - w / 2, cy)]
    draw.polygon(pts, outline="black")
    draw.line(pts + [pts[0]], fill="black", width=2)
    center_text(draw, (cx - w / 4, cy - h / 4, cx + w / 4, cy + h / 4), text, fnt)


def label(draw, xy, text, fnt):
    draw.text(xy, text, font=fnt, fill="black")


def stamp(draw, x, y, w, h, topic):
    draw.rectangle([x, y, x + w, y + h], outline="black", width=2)
    draw.line([(x, y + h * 0.42), (x + w, y + h * 0.42)], fill="black", width=2)
    draw.line([(x, y + h * 0.70), (x + w, y + h * 0.70)], fill="black", width=2)
    draw.line([(x + w * 0.72, y + h * 0.70), (x + w * 0.72, y + h)], fill="black", width=2)
    fnt = font(18, bold=True)
    small = font(16, bold=True)
    center_text(draw, (x, y, x + w, y + h * 0.42), topic, fnt)
    center_text(draw, (x, y + h * 0.42, x + w, y + h * 0.70), "Схема программы", fnt)
    center_text(draw, (x, y + h * 0.70, x + w * 0.72, y + h), "Кафедра ПОИТ", small)
    center_text(draw, (x + w * 0.72, y + h * 0.70, x + w, y + h), "БГУИР КР\n001", small)


def stick(draw, x, y, name):
    fnt = font(22, bold=True)
    draw.ellipse([x - 16, y - 78, x + 16, y - 46], outline="black", width=2)
    draw.line([(x, y - 46), (x, y - 8)], fill="black", width=2)
    draw.line([(x - 26, y - 32), (x + 26, y - 32)], fill="black", width=2)
    draw.line([(x, y - 8), (x - 22, y + 28)], fill="black", width=2)
    draw.line([(x, y - 8), (x + 22, y + 28)], fill="black", width=2)
    tw = draw.textlength(name, font=fnt)
    draw.text((x - tw / 2, y + 36), name, font=fnt, fill="black")


def ellipse(draw, cx, cy, w, h, text):
    draw.ellipse([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], outline="black", width=2)
    center_text(draw, (cx - w / 2 + 12, cy - h / 2, cx + w / 2 - 12, cy + h / 2), text, font(20))


def dashed(draw, points, width=2, dash=10, gap=7):
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
        if length == 0:
            continue
        dx, dy = (x2 - x1) / length, (y2 - y1) / length
        pos = 0
        while pos < length:
            end = min(pos + dash, length)
            draw.line([(x1 + dx * pos, y1 + dy * pos), (x1 + dx * end, y1 + dy * end)], fill="black", width=width)
            pos += dash + gap


def open_arrow(draw, x, y, direction):
    size = 12
    if direction == "right":
        draw.line([(x - 16, y - size), (x, y), (x - 16, y + size)], fill="black", width=2)
    elif direction == "left":
        draw.line([(x + 16, y - size), (x, y), (x + 16, y + size)], fill="black", width=2)
    elif direction == "down":
        draw.line([(x - size, y - 16), (x, y), (x + size, y - 16)], fill="black", width=2)
    elif direction == "up":
        draw.line([(x - size, y + 16), (x, y), (x + size, y + 16)], fill="black", width=2)


def use_cases():
    image = Image.new("RGB", (1800, 1280), "white")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([250, 30, 1500, 1200], radius=8, outline="black", width=3)
    title = font(26, bold=True)
    center_text(draw, (250, 40, 1500, 90), "Веб-приложение для поиска репетиторов", title)
    stick(draw, 120, 280, "Гость")
    stick(draw, 120, 620, "Ученик")
    stick(draw, 120, 980, "Преподаватель")
    stick(draw, 1680, 420, "Администратор")
    stick(draw, 1680, 900, "Владелец")

    nodes = {
        "catalog": (460, 180, "Просмотр\nкаталога"),
        "card": (780, 180, "Просмотр\nкарточки"),
        "filter": (460, 340, "Фильтрация\nи сортировка"),
        "register": (460, 520, "Регистрация"),
        "login": (780, 520, "Вход"),
        "booking": (460, 720, "Создание\nзаявки"),
        "slot": (780, 720, "Выбор\nсвободного слота"),
        "profile": (1100, 720, "Ведение\nанкеты"),
        "handle": (460, 940, "Обработка\nзаявки"),
        "cancel": (780, 940, "Отмена\nзаявки"),
        "chat": (1100, 940, "Переписка\nпо заявке"),
        "message": (1100, 1120, "Отправка\nсообщения"),
        "moderate": (1360, 300, "Модерация\nанкет"),
        "dict": (1360, 500, "Ведение\nсправочников"),
        "admin": (1360, 760, "Назначение\nадминистратора"),
        "audit": (1360, 980, "Просмотр\nжурнала"),
    }
    for cx, cy, text in nodes.values():
        ellipse(draw, cx, cy, 230, 110, text)

    def assoc(ax, ay, key, side="left"):
        cx, cy, _ = nodes[key]
        edge = cx - 115 if side == "left" else cx + 115
        draw.line([(ax, ay), (edge, cy)], fill="black", width=2)

    assoc(150, 250, "catalog")
    assoc(150, 250, "register")
    assoc(150, 250, "login")
    assoc(150, 590, "booking")
    assoc(150, 590, "cancel")
    assoc(150, 590, "chat")
    assoc(150, 950, "profile")
    assoc(150, 950, "handle")
    assoc(150, 950, "chat")
    assoc(1650, 390, "moderate", "right")
    assoc(1650, 390, "dict", "right")
    assoc(1650, 870, "admin", "right")
    assoc(1650, 870, "audit", "right")

    def relate(src, dst, kind, direction, label_xy):
        x1, y1, _ = nodes[src]
        x2, y2, _ = nodes[dst]
        if direction == "right":
            start, end = (x1 + 115, y1), (x2 - 128, y2)
        elif direction == "down":
            start, end = (x1, y1 + 55), (x2, y2 - 68)
        elif direction == "up":
            start, end = (x1, y1 - 55), (x2, y2 + 68)
        else:
            start, end = (x1 - 115, y1), (x2 + 128, y2)
        dashed(draw, [start, end])
        open_arrow(draw, end[0], end[1], direction)
        label(draw, label_xy, kind, font(18, bold=True))

    relate("catalog", "card", "«include»", "right", (560, 120))
    relate("filter", "catalog", "«extend»", "up", (490, 250))
    relate("booking", "slot", "«include»", "right", (560, 660))
    relate("cancel", "handle", "«extend»", "left", (560, 880))
    relate("message", "chat", "«extend»", "up", (1130, 1020))

    image.save(OUT / "use-cases.png", "PNG")


def program_scheme():
    image = Image.new("RGB", (1100, 1680), "white")
    draw = ImageDraw.Draw(image)
    fnt = font(18)
    small = font(16)
    mx, ex = 300, 820
    terminator(draw, mx, 46, 220, 46, "Начало", fnt)
    parallelogram(draw, mx, 140, 300, 58, "Получить запрос", fnt)
    rectangle(draw, mx, 250, 340, 70, "Проверить запрос по описанию интерфейса", small)
    diamond(draw, mx, 390, 210, 120, "Данные\nверны?", small)
    rectangle(draw, ex, 390, 250, 70, "Сформировать сообщение о неверных данных", small)
    rectangle(draw, mx, 560, 320, 64, "Проверить маркер доступа и роль", small)
    diamond(draw, mx, 700, 210, 120, "Доступ\nесть?", small)
    rectangle(draw, ex, 700, 250, 70, "Сформировать сообщение об отказе", small)
    rectangle(draw, mx, 860, 320, 64, "Выполнить операцию предметной области", small)
    diamond(draw, mx, 1000, 230, 120, "Операция\nвыполнена?", small)
    rectangle(draw, ex, 1000, 250, 70, "Сформировать сообщение об ошибке", small)
    rectangle(draw, mx, 1160, 300, 64, "Подготовить успешный ответ", fnt)

    line_arrow(draw, [(mx, 69), (mx, 111)], "down")
    line_arrow(draw, [(mx, 169), (mx, 215)], "down")
    line_arrow(draw, [(mx, 285), (mx, 330)], "down")
    line_arrow(draw, [(mx, 450), (mx, 528)], "down")
    line_arrow(draw, [(mx, 592), (mx, 640)], "down")
    line_arrow(draw, [(mx, 760), (mx, 828)], "down")
    line_arrow(draw, [(mx, 892), (mx, 940)], "down")
    line_arrow(draw, [(mx, 1060), (mx, 1128)], "down")

    line_arrow(draw, [(mx + 105, 390), (ex - 125, 390)], "right")
    line_arrow(draw, [(mx + 105, 700), (ex - 125, 700)], "right")
    line_arrow(draw, [(mx + 115, 1000), (ex - 125, 1000)], "right")
    label(draw, (mx + 8, 455), "да", small)
    label(draw, (mx + 112, 360), "нет", small)
    label(draw, (mx + 8, 768), "да", small)
    label(draw, (mx + 112, 670), "нет", small)
    label(draw, (mx + 8, 1068), "да", small)
    label(draw, (mx + 122, 970), "нет", small)

    bus = 1000
    for y in (390, 700, 1000):
        draw.line([(ex + 125, y), (bus, y)], fill="black", width=2)
    draw.line([(bus, 390), (bus, 1288)], fill="black", width=2)
    draw.line([(mx, 1192), (mx, 1288), (bus, 1288)], fill="black", width=2)
    line_arrow(draw, [(mx, 1288), (mx, 1335)], "down")
    parallelogram(draw, mx, 1388, 280, 58, "Выдать ответ", fnt)
    line_arrow(draw, [(mx, 1417), (mx, 1464)], "down")
    terminator(draw, mx, 1490, 220, 46, "Конец", fnt)
    stamp(draw, 80, 1545, 940, 110, "Веб-приложение для поиска репетиторов")
    image.save(OUT / "program.png", "PNG")


def algorithm(path, steps):
    """steps: list of (kind, text). kind in start, para, process, decision, side, end.
    side ставится справа от предыдущего решения и уходит на общую шину.
    """
    image = Image.new("RGB", (1000, 1500), "white")
    draw = ImageDraw.Draw(image)
    fnt = font(18)
    small = font(16)
    mx, ex = 280, 760
    y = 40
    gap = 28
    anchors = []
    decisions = []
    for kind, text in steps:
        if kind == "start" or kind == "end":
            h, w = 46, 220
            terminator(draw, mx, y + h / 2, w, h, text, fnt)
        elif kind == "para":
            h, w = 58, 300
            parallelogram(draw, mx, y + h / 2, w, h, text, fnt)
        elif kind == "process":
            h, w = 72, 340
            rectangle(draw, mx, y + h / 2, w, h, text, small)
        elif kind == "decision":
            h, w = 120, 220
            diamond(draw, mx, y + h / 2, w, h, text, small)
            decisions.append((y + h / 2, h, w))
        elif kind == "side":
            h, w = 72, 250
            cy = decisions[-1][0]
            rectangle(draw, ex, cy, w, h, text, small)
            line_arrow(draw, [(mx + decisions[-1][2] / 2, cy), (ex - w / 2, cy)], "right")
            label(draw, (mx + decisions[-1][2] / 2 + 6, cy - 28), "нет", small)
            anchors.append(cy)
            y += 0
            continue
        else:
            raise ValueError(kind)
        if anchors or y > 40:
            pass
        prev_bottom = y
        y += h + gap
        if kind != "start":
            line_arrow(draw, [(mx, prev_bottom - gap), (mx, prev_bottom)], "down")
        if kind == "decision":
            label(draw, (mx + 8, prev_bottom + h + 2), "да", small)
    bus = 940
    if anchors:
        for cy in anchors:
            draw.line([(ex + 125, cy), (bus, cy)], fill="black", width=2)
        draw.line([(bus, min(anchors)), (bus, y - gap)], fill="black", width=2)
        draw.line([(mx, y - gap), (bus, y - gap)], fill="black", width=2)
    image.save(path, "PNG")


def booking_algorithm():
    image = Image.new("RGB", (1040, 1320), "white")
    draw = ImageDraw.Draw(image)
    fnt = font(18)
    small = font(16)
    mx, ex = 290, 790
    terminator(draw, mx, 40, 210, 44, "Начало", fnt)
    parallelogram(draw, mx, 125, 320, 56, "Получить слот и предмет", fnt)
    rectangle(draw, mx, 230, 360, 70, "Проверить анкету, предмет и свободу слота", small)
    diamond(draw, mx, 370, 220, 116, "Условия\nвыполнены?", small)
    rectangle(draw, ex, 370, 240, 70, "Сформировать сообщение об отказе", small)
    rectangle(draw, mx, 530, 340, 68, "Записать заявку и открыть переписку", small)
    rectangle(draw, mx, 640, 340, 64, "Зафиксировать событие в журнале", small)
    rectangle(draw, mx, 748, 320, 64, "Подготовить карточку заявки", fnt)
    parallelogram(draw, mx, 900, 280, 56, "Выдать результат", fnt)
    terminator(draw, mx, 1000, 210, 44, "Конец", fnt)
    line_arrow(draw, [(mx, 62), (mx, 97)], "down")
    line_arrow(draw, [(mx, 153), (mx, 195)], "down")
    line_arrow(draw, [(mx, 265), (mx, 312)], "down")
    line_arrow(draw, [(mx, 428), (mx, 496)], "down")
    line_arrow(draw, [(mx, 564), (mx, 608)], "down")
    line_arrow(draw, [(mx, 672), (mx, 716)], "down")
    line_arrow(draw, [(mx + 110, 370), (ex - 120, 370)], "right")
    label(draw, (mx + 8, 436), "да", small)
    label(draw, (mx + 118, 342), "нет", small)
    bus = 960
    draw.line([(ex + 120, 370), (bus, 370), (bus, 836), (mx, 836)], fill="black", width=2)
    draw.line([(mx, 780), (mx, 836)], fill="black", width=2)
    line_arrow(draw, [(mx, 836), (mx, 872)], "down")
    line_arrow(draw, [(mx, 928), (mx, 978)], "down")
    image.save(OUT / "algorithm-booking.png", "PNG")


def message_algorithm():
    image = Image.new("RGB", (1040, 1480), "white")
    draw = ImageDraw.Draw(image)
    fnt = font(18)
    small = font(16)
    mx, ex = 290, 790
    terminator(draw, mx, 40, 210, 44, "Начало", fnt)
    parallelogram(draw, mx, 125, 320, 56, "Получить текст сообщения", fnt)
    rectangle(draw, mx, 230, 360, 70, "Найти переписку и проверить участника", small)
    diamond(draw, mx, 370, 220, 116, "Участник\nдопущен?", small)
    rectangle(draw, ex, 370, 240, 64, "Сформировать отказ в доступе", small)
    diamond(draw, mx, 540, 240, 116, "Заявка закрыта?", small)
    rectangle(draw, ex, 540, 240, 64, "Сформировать сообщение о закрытии", small)
    rectangle(draw, mx, 700, 320, 64, "Сохранить сообщение", fnt)
    rectangle(draw, mx, 808, 360, 68, "Передать сообщение участникам переписки", small)
    parallelogram(draw, mx, 970, 280, 56, "Выдать результат", fnt)
    terminator(draw, mx, 1070, 210, 44, "Конец", fnt)
    line_arrow(draw, [(mx, 62), (mx, 97)], "down")
    line_arrow(draw, [(mx, 153), (mx, 195)], "down")
    line_arrow(draw, [(mx, 265), (mx, 312)], "down")
    line_arrow(draw, [(mx, 428), (mx, 482)], "down")
    line_arrow(draw, [(mx, 598), (mx, 668)], "down")
    line_arrow(draw, [(mx, 732), (mx, 774)], "down")
    line_arrow(draw, [(mx + 110, 370), (ex - 120, 370)], "right")
    line_arrow(draw, [(mx + 120, 540), (ex - 120, 540)], "right")
    label(draw, (mx + 8, 436), "да", small)
    label(draw, (mx + 118, 342), "нет", small)
    label(draw, (mx - 78, 606), "нет", small)
    label(draw, (mx + 128, 512), "да", small)
    bus = 970
    draw.line([(ex + 120, 370), (bus, 370)], fill="black", width=2)
    draw.line([(ex + 120, 540), (bus, 540)], fill="black", width=2)
    draw.line([(bus, 370), (bus, 906)], fill="black", width=2)
    draw.line([(mx, 842), (mx, 906), (bus, 906)], fill="black", width=2)
    line_arrow(draw, [(mx, 906), (mx, 942)], "down")
    line_arrow(draw, [(mx, 998), (mx, 1048)], "down")
    image.save(OUT / "algorithm-message.png", "PNG")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    use_cases()
    program_scheme()
    booking_algorithm()
    message_algorithm()
    print(OUT)


if __name__ == "__main__":
    main()
