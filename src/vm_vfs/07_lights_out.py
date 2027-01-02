# SPDX-FileCopyrightText: 2027 PyDevices
#
# SPDX-License-Identifier: MIT
"""Flip a tile and its neighbours. Turn every light off to win.

Tap the display to make a move. Tap again after solving to start a new board.
Try changing N to make the grid smaller or larger.
"""

import random
import board_config
import appdev
import inputevents as events
import pygraphics as pg
from board_config import display_drv as d
from palettes import get_palette

app = appdev.App(board_config)

W, H = d.width, d.height
N = 5
palette = get_palette()
BG, OFF, ON, WIN, TEXT, DIM = (
    palette.BLACK, palette.BLUE, palette.YELLOW, palette.LIME,
    palette.WHITE, palette.CYAN,
)
font = pg.Font(height=16)

# This centred grid and its labels stay inside the round display's rim.
CELL = min(W, H) * 3 // (5 * N)
GAP = max(2, CELL // 10)
X0 = (W - CELL * N + GAP) // 2
Y0 = (H - CELL * N + GAP) // 2
STATUS_Y = Y0 + CELL * N + 5

lit = [[False] * N for _ in range(N)]
game = {"moves": 0, "solved": False}


def neighbours(r, c):
    for rr, cc in ((r, c), (r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= rr < N and 0 <= cc < N:
            yield rr, cc


def draw_tile(r, c):
    colour = WIN if game["solved"] else (ON if lit[r][c] else OFF)
    size = CELL - GAP
    pg.round_rect(d, X0 + c * CELL, Y0 + r * CELL, size, size, CELL // 6, colour, True)


def draw_status():
    d.fill_rect(0, STATUS_Y, W, font.height, BG)
    if game["solved"]:
        msg, colour = "Solved in %d" % game["moves"], WIN
    else:
        count = sum(row.count(True) for row in lit)
        msg, colour = "Moves %d  Lit %d" % (game["moves"], count), DIM
    font.text(d, msg, (W - font.text_width(msg)) // 2, STATUS_Y, colour)


def draw_all():
    d.fill(BG)
    title = "LIGHTS OUT"
    font.text(d, title, (W - font.text_width(title)) // 2, Y0 - 22, TEXT)
    for r in range(N):
        for c in range(N):
            draw_tile(r, c)
    draw_status()


def press(r, c):
    # Play one move. Also callable from the REPL.
    for rr, cc in neighbours(r, c):
        lit[rr][cc] = not lit[rr][cc]
    game["moves"] += 1
    if not any(any(row) for row in lit):
        game["solved"] = True
        draw_all()
        print("Solved in", game["moves"], "moves")
        return
    for rr, cc in neighbours(r, c):
        draw_tile(rr, cc)
    draw_status()


def new_game(seed=None):
    if seed is not None:
        random.seed(seed)
    game["moves"] = 0
    game["solved"] = False
    for r in range(N):
        for c in range(N):
            lit[r][c] = False
    while not any(any(row) for row in lit):
        for r in range(N):
            for c in range(N):
                if random.getrandbits(1):
                    for rr, cc in neighbours(r, c):
                        lit[rr][cc] = not lit[rr][cc]
    draw_all()


def on_down(event):
    if game["solved"]:
        new_game()
        return
    c = (event.pos[0] - X0) // CELL
    r = (event.pos[1] - Y0) // CELL
    if 0 <= r < N and 0 <= c < N:
        press(r, c)


app.on(events.MOUSEBUTTONDOWN, on_down)
new_game(2027)
print("Lights Out on", W, "x", H, "- tap tiles, or call press(row, col) at the REPL.")
