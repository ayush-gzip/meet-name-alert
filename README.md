# Meet Name Alert

Meet Name Alert checks new Google Meet captions for your name or another phrase. It can play a sound, show a desktop notification, or speak an alert.

It does not request microphone access. Google Meet creates the captions.

## Browser support

The extension uses Chrome Manifest V3. It is intended for current Chromium browsers such as Chrome, Edge, Brave, and Arc on Windows, macOS, and Linux.

## Install

1. Download this repository as a ZIP and extract it, or clone it:

   ```bash
   git clone https://github.com/ayush-gzip/meet-name-alert.git
   ```

2. Open the extension page for your browser:
   - Chrome or Arc: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Select the `meet-name-alert` folder.
6. Pin **Meet Name Alert** to the browser toolbar if you want quick access.

## Use

1. Join a Google Meet call.
2. Open **Meet Name Alert** from the browser toolbar.
3. Enter your name, nicknames, or phrases. Separate them with commas.
4. Select the alert settings that you want.
5. Select **Save Settings**.
6. Select **Start Listening**.

The extension checks captions that appear after listening starts. Captions that were already visible do not cause an alert.

To stop caption checks and any scheduled sound or voice alerts, open the extension and select **Stop Listening**.

The **Test alert** button works while listening is paused. This lets you check the selected sound and notification settings without joining a meeting.

## Settings

- **Names or phrases:** Text that causes an alert. Matching is not case-sensitive.
- **Sound:** Plays the selected sound three times.
- **Sound style:** Buzz, digital siren, or gentle chime.
- **Volume:** Sets the alert volume.
- **Desktop notification:** Shows the speaker and matched caption.
- **Voice alert:** Speaks a short message after the sound.
- **Auto-enable captions:** Tries to turn on Meet captions when listening starts.

## Privacy

- The extension runs only on `https://meet.google.com/*`.
- It does not send names, captions, or meeting data to an external server.
- Names and phrases are stored in Chrome sync storage. The browser can sync them to your other signed-in browser profiles.
- The last 25 matched captions, speaker names, times, and Meet tab titles are stored in local extension storage.
- Desktop notifications can show the speaker and caption on the operating system lock screen, depending on your notification settings.
- Select **Clear** under **Recent mentions** to remove the saved local history.

## Troubleshooting

### No alert occurs

1. Confirm that **Listening** is active in the popup.
2. Confirm that Meet captions are visible.
3. Confirm that your saved phrase matches the caption text.
4. Select **Test alert** to check the sound and notification settings.

### An alert occurs while paused

1. Reload the extension on the browser extension page.
2. Refresh open Google Meet tabs after reloading the extension.
3. Disable duplicate copies of this extension.
4. Disable the standalone Tampermonkey userscript if you also installed it. The userscript has its own always-on behavior and does not use the extension popup.

### Notifications do not appear

Confirm that notifications are enabled for the browser in the operating system settings.

## Source files

- `manifest.json`: Extension permissions and entry points.
- `content.js`: Caption detection and alert lifecycle.
- `background.js`: Notifications, badge state, and Meet tab focus.
- `popup.html`, `popup.css`, and `popup.js`: Popup interface and settings.
- `userscript.js`: Optional standalone Tampermonkey version. Do not run it with the extension.

## License

MIT
