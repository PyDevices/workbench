# SPDX-FileCopyrightText: 2027 PyDevices
#
# SPDX-License-Identifier: MIT
"""Paint by connecting incoming touch positions.

Try dragging quickly across the display. Change BRUSH to make wider strokes.
"""
import appdev
import board_config
import inputevents as events
from board_config import display_drv
from palettes import get_palette

app = appdev.App(board_config)
pal = get_palette()
BRUSH = 6
previous = None


def paint(x, y):
    width, height = display_drv.width, display_drv.height
    left = max(0, min(width - BRUSH, x - BRUSH // 2))
    top = max(0, min(height - BRUSH, y - BRUSH // 2))
    display_drv.fill_rect(left, top, BRUSH, BRUSH, pal.CYAN)


@app.on(events.MOUSEBUTTONDOWN)
def start(event):
    global previous
    previous = event.pos
    paint(*previous)


@app.on(events.MOUSEMOTION)
def drag(event):
    global previous
    if previous is None:
        return
    x, y = previous
    dx, dy = event.pos[0] - x, event.pos[1] - y
    steps = max(1, (max(abs(dx), abs(dy)) + BRUSH - 2) // (BRUSH - 1))
    for step in range(1, steps + 1):
        paint(x + dx * step // steps, y + dy * step // steps)
    previous = event.pos


@app.on(events.MOUSEBUTTONUP)
def stop(_event):
    global previous
    previous = None


display_drv.fill(pal.BLACK)
print("Drag on the display to paint")
