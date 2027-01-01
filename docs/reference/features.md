# Features

- No software installation required, works out of the box
- Covers most of the functionality of tools like `Thonny`, `mpremote`, `ampy`, `rshell`
- **Multiple ways to connect** on **Windows**, **MacOS**, **Linux**, **Android**, **iOS**, **Chromebook**
  - [`Direct USB / Serial`](../guides/connect-over-usb.md)
  - [`WebREPL over internet 🌎`](../guides/connect-over-the-internet.md)
  - [`WebREPL in local network`](../guides/connect-over-your-network.md)
  - [`Bluetooth LE`](../guides/connect-over-bluetooth.md)
  - [`P2P/WebRTC Bridge`](https://workbench.pydevices.com/bridge.html)
  - [`Virtual Device`](https://workbench.pydevices.com/?vm=1), also on its own simulator toolbar button
- **File Editor**
  - Syntax highlighting for `.py`, `.json`, `.inf`, `.toml`, `.pem`
  - Auto expand/minify of `.json` files
  - Viewer mode for `Markdown`
  - `Hex` viewer for binary files
  - Unicode support (`UTF8`)
  - Run file without saving
- **File Manager**
  - Add, remove files and directories
  - Removing a directory takes everything inside it
  - Create files and multiple levels of directories at once (use "/" in the name)
  - Expand / collapse directories
  - Move files and directories by dragging them within the tree
  - Upload by dropping files and folders from the desktop
  - Download by dragging a file/folder out of the browser onto the desktop.  
    In most cases you'll need to drag it twice - first to initiate reading data off the device, the next one to save the file.
  - Root FS stats display
- **Package Manager**
  - Official `micropython-lib` index
  - **Tools > Install omip.py on the device** puts `omip.py` on the connected board or the simulator, so it can run `omip.install("package")` itself, for OmniPython packages and what they need from `micropython-lib`
- **MicroPython compiler**
  - Runs in-browser using WebAssembly
  - Instant syntax check in the editor
  - Saving compiled `.mpy` files
- **Terminal / REPL**
  - VT100 (ANSI escape sequences) support
- Improved UX
  - Progressive Web App
  - Device and system info display
  - Responsive layout, full screen mode, usable on smartphones
  - Use of natural sorting
  - Interface translations ([contribute a translation](https://github.com/PyDevices/workbench/tree/main/src/lang)). The welcome guide is in English.

`mpremote` is still a good tool for automation.
