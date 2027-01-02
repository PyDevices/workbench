# SPDX-FileCopyrightText: 2027 PyDevices
#
# SPDX-License-Identifier: MIT
"""Play a short tone using the board's audio output.

Listen for the beep. Change the frequency from 440 to 660 and run it again.
"""
import time

import board_peripherals
import synthio

audio = board_peripherals.audio_out(latency="low")
synth = synthio.Synthesizer(
    sample_rate=audio.format.rate, channel_count=audio.format.channels
)
audio.play(synth)

note = synthio.Note(440)
synth.press(note)
time.sleep(0.4)
synth.release(note)
print("Played a 440 Hz tone")
