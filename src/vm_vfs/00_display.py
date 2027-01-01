# SPDX-FileCopyrightText: 2027 PyDevices
#
# SPDX-License-Identifier: MIT
"""Draw directly on the display using named colors.

Try running this file and counting the color bands. Add a color to the list.
"""
from board_config import display_drv
from palettes import get_palette

pal = get_palette()
colors = [pal.RED, pal.YELLOW, pal.LIME, pal.CYAN, pal.BLUE, pal.MAGENTA]
width, height = display_drv.width, display_drv.height
display_drv.fill(pal.BLACK)

for index, color in enumerate(colors):
    left = index * width // len(colors)
    right = (index + 1) * width // len(colors)
    display_drv.fill_rect(left, height // 4, right - left, height // 2, color)

print("Display color bands")
