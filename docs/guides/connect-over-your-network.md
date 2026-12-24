# Connect a board over your local network

A board on your Wi-Fi can serve WebREPL, and Workbench connects to it from any computer on the same network. There are two ways to do it. Use the first in Chrome or Edge, and the second in any browser.

You need WebREPL running on the board with a password. On stock MicroPython, run `import webrepl_setup` once at the board's prompt and follow the questions: it saves the password in `webrepl_cfg.py` and starts WebREPL at every boot. The board's address is the one it prints when it joins your Wi-Fi, such as `192.168.1.123`.

## From the Workbench site, in Chrome or Edge

1. Open [Workbench](https://workbench.pydevices.com/) and press the WebREPL button.
2. Enter the board's address, for example `192.168.1.123`.
3. When the browser asks to allow access to devices on your local network, choose Allow.
4. Enter the board's WebREPL password.

You stay on the Workbench site, so everything it can do there, such as USB and app install, still works. Firefox and Safari don't let a secure page open a connection to a board like this. If you decline the prompt, or use one of those browsers, Workbench says so and opens the board's own page instead, which is the second way.

## From the board's own page, in any browser

The board serves a small page over plain HTTP at `http://<address>:8266/`. By default that page loads the original MicroPython WebREPL client. To have it load Workbench instead, add this line to `webrepl_cfg.py` on the board and restart it:

```py
BASE = "https://workbench.pydevices.com/"
```

Then open `http://192.168.1.123:8266/` (with your board's address). Workbench loads, connects to the board by itself and asks for the password. If you use mcuctl, `mcuctl wifi enable` will write this line for you in a coming release.

## What each way can't do

A page served over plain HTTP isn't a secure context, so a Workbench opened from the board can't use USB or Bluetooth, and can't be installed as an app. Its settings are kept per board, because the browser files them under the board's address, so a setting you change on one board's page isn't changed on another's or on the Workbench site.

## Notes

The password is the one in `webrepl_cfg.py`, at least 4 characters. The connection isn't encrypted, so use it on a network you trust. To reach a board over the internet instead, use [a relay](connect-over-the-internet.md).
