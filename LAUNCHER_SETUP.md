# Byte Standalone Launcher Setup

Launch Byte like a native cyberpunk desktop application—no browser tabs, address bar, or manual terminal commands required.

## Prerequisites

- **Node.js 18+** installed and available on your system `PATH`
- **Google Chrome** or **Microsoft Edge** (recommended for chromeless `--app` window mode; falls back to your default browser automatically)
- First-time launches run `npm install` automatically if `node_modules` is missing

---

## Windows (`launch-byte.bat`)

### Run Immediately
Double-click `launch-byte.bat` in the project root. It will:
1. Start `server.ts` (`npm run dev`) in a minimized **Byte Server** window (or reuse it if port `3000` is already running).
2. Wait until `http://localhost:3000` responds.
3. Open Byte in a clean, chromeless Chrome/Edge window (`1280×820`).

### Pin to Desktop
1. Right-click `launch-byte.bat` → **Show more options** → **Send to** → **Desktop (create shortcut)**.
2. Rename the Desktop shortcut to **Byte**.
3. *(Optional)* Right-click the shortcut → **Properties** → **Change Icon…** to pick a custom `.ico` file, and set **Run** to **Minimized** so only the Byte app window appears.

### Pin to Taskbar
Windows doesn't allow pinning `.bat` files directly, so wrap the shortcut with `cmd.exe`:
1. Right-click your Desktop → **New** → **Shortcut**.
2. In the location box, enter:
   ```text
   cmd.exe /c "C:\full\path\to\launch-byte.bat"
   ```
3. Name it **Byte** and click **Finish**.
4. Right-click the new **Byte** shortcut → **Properties** → set **Run** to **Minimized** (and optionally assign a custom icon).
5. Right-click the shortcut → **Pin to taskbar**.

### Stop the Server
Close the minimized **Byte Server** window in your taskbar (or press `Ctrl+C` inside it).

---

## macOS & Linux (`launch-byte.sh`)

### Make Executable & Run
Open a terminal in the project folder once and run:
```bash
chmod +x launch-byte.sh
./launch-byte.sh
```
Press `Ctrl+C` in the terminal window when you want to stop Byte's local server.

### Pin on macOS (Desktop / Dock)
- **Quick Automator App (recommended for the Dock):**
  1. Open **Automator** → **New Document** → choose **Application**.
  2. Add the **Run Shell Script** action and paste:
     ```bash
     "/full/path/to/launch-byte.sh"
     ```
  3. Save it as **Byte.app** in `/Applications`.
  4. Drag **Byte.app** onto your **Dock** or **Desktop**.
- **Alternative:** Right-click `launch-byte.sh` → **Get Info** → **Open with** → select **Terminal** so double-clicking runs it directly.

### Pin on Linux (Desktop / App Dock)
Create `~/.local/share/applications/byte.desktop`:
```ini
[Desktop Entry]
Name=Byte
Comment=Byte Standalone Cyberpunk Assistant
Exec=/full/path/to/launch-byte.sh
Terminal=true
Type=Application
Categories=Development;Utility;
```
Make it executable with `chmod +x ~/.local/share/applications/byte.desktop`, then search for **Byte** in your application launcher and pin it to your dock or taskbar.

---

## Notes
- **Already running?** Re-launching the shortcut detects port `3000` and opens a fresh Byte window without starting a duplicate server.
- **Custom port:** On macOS/Linux you can run `PORT=3001 ./launch-byte.sh` (or edit `BYTE_PORT` in `launch-byte.bat`). Note that `server.ts` defaults to port `3000`.
