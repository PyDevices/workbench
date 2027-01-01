# SPDX-FileCopyrightText: 2027 PyDevices
#
# SPDX-License-Identifier: MIT
"""Draw shapes and text into a framebuffer, then show it on the display.

Try running this file. Change the radius of the circle.
"""
from board_config import display_drv
from palettes import get_palette
import pygraphics as pg

pal = get_palette()
width, height = display_drv.width, display_drv.height
pixels = bytearray(width * height * 2)  # RGB565 uses two bytes per pixel.
frame = pg.FrameBuffer(pixels, width, height, pg.RGB565)
cx, cy = width // 2, height // 2
radius = min(width, height) // 5

frame.fill(pal.BLACK)
pg.circle(frame, cx, cy, radius, pal.CYAN)
pg.rect(frame, cx - radius, cy - radius, 2 * radius, 2 * radius, pal.BLUE)
pg.line(frame, cx - radius, cy, cx + radius, cy, pal.YELLOW)
pg.text8(frame, "Shapes", cx - 24, cy + radius + 12, pal.WHITE)
display_drv.blit_rect(pixels, 0, 0, width, height)

print("Shapes and text drawn")
