# SPDX-FileCopyrightText: 2026 Brad Barnett
#
# SPDX-License-Identifier: MIT
"""Connect LVGL buttons to a counter.

Click +1, -1 and Reset. Change how much the +1 button adds.
"""
from appdev import lvgl
from board_config import display_drv
from palettes import get_palette

lvgl.start()
import lvgl as lv

pal = get_palette(color_depth=24)

# Clean active screen from previous runs
scr = lv.screen_active()
scr.clean()
scr.set_style_bg_color(lv.color_hex(pal.BLACK), 0)

# Card Container
card = lv.obj(scr)
card.set_size(min(display_drv.width * 4 // 5, 280), min(display_drv.height - 40, 200))
card.center()
card.set_style_bg_color(lv.color_hex(pal.NAVY), 0)
card.set_style_border_color(lv.color_hex(pal.GREY), 0)
card.set_style_border_width(2, 0)
card.set_style_radius(16, 0)
card.set_style_pad_all(16, 0)

# Title Label with dynamic LVGL version
title = lv.label(card)
title.set_text("LVGL Counter")
title.set_style_text_color(lv.color_hex(pal.WHITE), 0)
title.align(lv.ALIGN.TOP_MID, 0, 0)

# Counter Value
count = 0
lbl_count = lv.label(card)
lbl_count.set_text("Count: 0")
lbl_count.set_style_text_color(lv.color_hex(pal.CYAN), 0)
lbl_count.align(lv.ALIGN.CENTER, 0, -10)


def btn_inc_cb(e):
    global count
    count += 1
    lbl_count.set_text(f"Count: {count}")
    print(f"Incremented: {count}")


def btn_dec_cb(e):
    global count
    count -= 1
    lbl_count.set_text(f"Count: {count}")
    print(f"Decremented: {count}")


def btn_reset_cb(e):
    global count
    count = 0
    lbl_count.set_text("Count: 0")
    print("Reset count to 0")


# Plus Button
btn_plus = lv.button(card)
btn_plus.set_size(42, 38)
btn_plus.align(lv.ALIGN.BOTTOM_RIGHT, 0, 0)
btn_plus.set_style_bg_color(lv.color_hex(pal.BLUE), 0)
btn_plus.add_event_cb(btn_inc_cb, lv.EVENT.CLICKED, None)
lbl_plus = lv.label(btn_plus)
lbl_plus.set_text("+1")
lbl_plus.center()

# Minus Button
btn_minus = lv.button(card)
btn_minus.set_size(42, 38)
btn_minus.align(lv.ALIGN.BOTTOM_LEFT, 0, 0)
btn_minus.set_style_bg_color(lv.color_hex(pal.GREY), 0)
btn_minus.add_event_cb(btn_dec_cb, lv.EVENT.CLICKED, None)
lbl_minus = lv.label(btn_minus)
lbl_minus.set_text("-1")
lbl_minus.center()

# Reset Button
btn_rst = lv.button(card)
btn_rst.set_size(54, 38)
btn_rst.align(lv.ALIGN.BOTTOM_MID, 0, 0)
btn_rst.set_style_bg_color(lv.color_hex(pal.MAROON), 0)
btn_rst.add_event_cb(btn_reset_cb, lv.EVENT.CLICKED, None)
lbl_rst = lv.label(btn_rst)
lbl_rst.set_text("Reset")
lbl_rst.center()

print("LVGL Counter initialized and active. Click buttons to interact!")
