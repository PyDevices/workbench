# SPDX-FileCopyrightText: 2026 Brad Barnett
#
# SPDX-License-Identifier: MIT
"""Make an LVGL thermostat dial with a drag event.

Select the round display preset and drag the ring. Change the starting temperature.
"""
from appdev import lvgl
from board_config import display_drv
from palettes import get_palette

lvgl.start()
import lvgl as lv

pal = get_palette(color_depth=24)
start_temperature = 22

# Clean active screen from previous runs
scr = lv.screen_active()
scr.clean()
scr.set_style_bg_color(lv.color_hex(pal.BLACK), 0)

# Temperature Arc (Interactive drag)
dim = min(display_drv.width, display_drv.height) - 30
arc = lv.arc(scr)
arc.set_size(dim, dim)
arc.set_rotation(135)
arc.set_bg_angles(0, 270)
arc.set_range(16, 32)
arc.set_value(start_temperature)
arc.center()

arc.set_style_arc_width(12, lv.PART.MAIN)
arc.set_style_arc_color(lv.color_hex(pal.GREY), lv.PART.MAIN)
arc.set_style_arc_width(12, lv.PART.INDICATOR)
arc.set_style_arc_color(lv.color_hex(pal.MAGENTA), lv.PART.INDICATOR)

# Labels
lbl_temp = lv.label(scr)
lbl_temp.set_text(f"{start_temperature} C")
lbl_temp.set_style_text_color(lv.color_hex(pal.WHITE), 0)
lbl_temp.align(lv.ALIGN.CENTER, 0, -10)

lbl_status = lv.label(scr)
lbl_status.set_text("COMFORT - HEATING")
lbl_status.set_style_text_color(lv.color_hex(pal.MAGENTA), 0)
lbl_status.align(lv.ALIGN.CENTER, 0, 24)


def arc_event_cb(e):
    val = arc.get_value()
    lbl_temp.set_text(f"{val} C")
    if val >= 25:
        lbl_status.set_text("HIGH - WARMING")
        arc.set_style_arc_color(lv.color_hex(pal.RED), lv.PART.INDICATOR)
    elif val <= 18:
        lbl_status.set_text("ECO - COOLING")
        arc.set_style_arc_color(lv.color_hex(pal.BLUE), lv.PART.INDICATOR)
    else:
        lbl_status.set_text("COMFORT - BALANCED")
        arc.set_style_arc_color(lv.color_hex(pal.MAGENTA), lv.PART.INDICATOR)
    print(f"Target Temperature: {val} C")


arc.add_event_cb(arc_event_cb, lv.EVENT.VALUE_CHANGED, None)
print("Drag the outer ring to adjust temperature!")
