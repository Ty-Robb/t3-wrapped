# Make your own Wrapped for T3 Code

Turn your 2026 usage into five posters. Pick the one you like and post the PNG. This is an unofficial community project, independent of T3 Code.

**Paste this into T3 Code** on the machine that stores your usage.

```text
Use https://github.com/Ty-Robb/t3-wrapped to make my 2026 Wrapped from my own local usage. Save all five PNGs to Downloads. Keep my data private.
```

If you already shared this link with your agent, just say **“Use this.”** The [agent instructions](#instructions-for-agents) below cover the rest.

<p>
  <a href="previews/press.jpg"><img src="previews/press.jpg" width="19%" alt="Newspaper with cumulative tokens"></a>
  <a href="previews/streak.jpg"><img src="previews/streak.jpg" width="19%" alt="Longest streak in blue and lime"></a>
  <a href="previews/terminal.jpg"><img src="previews/terminal.jpg" width="19%" alt="Retro terminal with daily volume"></a>
  <a href="previews/mix.jpg"><img src="previews/mix.jpg" width="19%" alt="Provider mix as a pink ring chart"></a>
  <a href="previews/chart.jpg"><img src="previews/chart.jpg" width="19%" alt="Daily tokens by provider on a dark background"></a>
</p>

All five previews use fictional data. [Get a prompt for a specific design](PROMPTS.md) or [make the cards without an agent](#use-the-offline-gallery).

## What you get

Each run creates a new **Wrapped-2026** folder with a unique suffix in Downloads. It contains five 2400 × 2880 PNGs, a local HTML report and suggested alt text. The report shows the exact token total. The cards round large numbers.

**Check the dates before you post.** A 30-day summary gives you a 30-day card. For a longer window, open **Usage**, clear model filters, choose **90 days** and wait for the scan. In [T3 Code v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16), the longest preset is 90 days and the default history retention is 92 days. Older records may be unavailable. A full-year card requires a saved summary covering the year.

## Use the offline gallery

1. [Download the ZIP](https://github.com/Ty-Robb/t3-wrapped/archive/refs/heads/main.zip), extract it and open **index.html** in a desktop browser. Keep the files together.
2. Select **Choose local usage files**. Open `~/.t3/userdata/usage-summary-cache-v1.json` on the machine running the T3 server. On a Mac, press **⌘⇧G** in the file picker and paste the path. On Windows, start in `%USERPROFILE%\.t3\userdata`.
3. Check that **Sample data** changed to **Local summary** or a machine count. Choose a style, then select **Download PNG**.

The gallery works offline. It doesn't send your file anywhere. **Share only the PNGs you review.** The original file can contain private paths and identifiers. The HTML report includes daily totals and provider details.

## Instructions for agents

When someone asks you to use this link, generate their images. Work on the user's T3 server machine in a temporary folder outside their project.

1. Download or clone this repository. Inspect the local scripts before running them. With Node.js 20 or newer, run `node make.mjs` from this folder. No package installation, login or API key is required.
2. The generator reads only the local usage summary under `$T3CODE_HOME/userdata` (default `~/.t3/userdata`). For a saved T3 summary the user specifies, run `node make.mjs --input "/path/to/summary.json"`. Keep all inputs and outputs outside the checkout. Never paste raw records into chat.
3. If there's no matching summary, ask the user to open **Usage** on the relevant machine, select a daily range such as **30 days** and let it finish. Retry after the refresh. If the build doesn't save this file, use a user-provided [T3 UsageSummary](https://github.com/pingdotgg/t3code/blob/v0.1.16/packages/contracts/src/usage.ts) or stop. Never substitute sample numbers, read conversations or change settings.
4. Automatic export uses a local Chromium browser such as Chrome or Edge. If the command exits with code 2, the report is ready but PNGs still need exporting. Set `CHROME_PATH` to the installed browser executable and retry, or open the report and download each style. If Node is unavailable, use the offline gallery.
5. Verify the date range, machine count and five PNGs. Give the user local links to the output folder, report and alt text. Flag any missing coverage. Don't upload files or publish anything.

### Several machines

Use only the summaries the user explicitly includes. Select one file per machine together in the gallery or pass each file separately.

```sh
node make.mjs --input "/path/to/laptop.json" --input "/path/to/desktop.json"
```

Choose the same dates and time zone on each machine. The reader checks source fingerprints and rejects duplicate hosts or known shared directories. It can't detect every copy of a synced log. Keep those runs separate when records may overlap. The generator never connects to other machines.

## How the numbers work

- The reader selects the newest matching summary per file, preferring a longer window on a tie. It never adds overlapping cache entries. It limits the dates to 2026 through the scan date in the summary's time zone.
- Total tokens include uncached input, cached input, cache writes and output. Output already includes reasoning. The cache hit rate divides cached input by all input, including writes.
- An active day has recorded tokens. A gap breaks a streak. Zero means no recorded usage for that day. Missing providers or expired records can leave gaps.
- Sessions come from distinct counts for the whole window. The generator omits them when unavailable, when it trims dates or when it combines machines. Less common providers may share an **Other** category.

To try the templates with fictional data, run `node make.mjs --demo`. Add `--html-only` to skip automatic PNG export or `--out "/path/to/folder"` to choose a different parent folder.
