# SPDX-FileCopyrightText: 2027 PyDevices
#
# SPDX-License-Identifier: MIT
"""Use a repeating timer to move a square.

Watch the square bounce between the edges. Change the timer interval in ms.
"""
import appdev
import board_config
from board_config import display_drv
from palettes import get_palette

app = appdev.App(board_config)
pal = get_palette()
side = 18
x, dx = display_drv.width // 2, 4
y = (display_drv.height - side) // 2
display_drv.fill(pal.BLACK)


@app.every(30)
def move(_timer):
    global x, dx
    display_drv.fill_rect(x, y, side, side, pal.BLACK)
    x = max(0, min(display_drv.width - side, x + dx))
    if x == 0 or x == display_drv.width - side:
        dx = -dx
    display_drv.fill_rect(x, y, side, side, pal.YELLOW)


print("Timer moving a square")
