# Run your first program

You can do this without a board. Workbench starts a MicroPython virtual device in your browser, with a display, the OmniPython libraries and example programs already on its file system.

1. Open <https://workbench.pydevices.com/> and click **Start the simulator**. The terminal prints a `>>>` prompt when the device is up.
2. Click `00_display.py` in the file tree and select **Run File ▶** (or press F5). Color bands appear on the display next to the editor.
3. Type at the `>>>` prompt:

   ```python
   >>> 6 * 7
   42
   ```

Add a color to the list and run the file again. Continue with the numbered lessons in the file tree to try graphics, touch, timers, LVGL, sound and a game. To put the same program on a real board, connect it ([USB](../guides/connect-over-usb.md), [Bluetooth](../guides/connect-over-bluetooth.md), [your network](../guides/connect-over-your-network.md)) and the file tree switches to the board's files.

The simulator starts as a 320 × 480 portrait display and has a resolution and shape picker, including round watch faces. Drag the bar beside the display to make its panel wider or narrower: the display grows in whole multiples of its pixels, so it stays sharp. Undock puts it in a window of its own, and Dock (or closing that window) brings it back.

More programs are in the [gallery](https://gallery.omnipython.org/); [open one in Workbench](../guides/open-a-gallery-example.md) by name.
