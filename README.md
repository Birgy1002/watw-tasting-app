# WATW Tasting Companion — Prototype v0.7

A small, mobile-first tasting app for private use on winery visits and at-home tastings.

## Included

- Guided tasting: Look → Nose → Palate → Character → Conclusion
- Quick tasting: Nose → Palate → Character → Conclusion
- White / Rosé / Red color logic
- Still / Sparkling / Fortified style logic
- Sparkling-specific fields for bubbles and mousse
- Shared Nose/Palate aroma & flavor taxonomy
- Nose-to-Palate helper shows the selected Nose aromas directly above Flavors; each chip can be toggled on/off for Palate without changing the Nose selection, and all can still be added in one tap
- 5-point structure and character scales
- Favorite, would-buy, price and bottles bought
- Birgit / Thomas taster field
- Local browser storage first (works offline after first load)
- PWA manifest + service worker
- Google Sheets export via Apps Script
- Deterministic Session ID / Wine ID so the same wine can be matched across tasters if session/wine details are entered consistently
- Record-ID based upsert in Google Sheets, so re-exporting updates a row instead of duplicating it

## GitHub Pages

1. Create a new GitHub repository.
2. Upload all files and folders from this project.
3. In GitHub: Settings → Pages.
4. Deploy from the main branch / root.
5. Open the generated Pages URL on the phone.
6. On iPhone: Share → Add to Home Screen.

> Keep the `icons` folder next to the other files.

## Google Sheets connection

**Privacy model:** the public GitHub code contains no personal Google Sheet URL, Sheet ID, or real export key. Each device stores its own Apps Script URL and export key in that browser's `localStorage`. Other visitors to the same GitHub Pages app do not receive those values.

`localStorage` is convenient rather than cryptographically protected: someone with access to the same browser profile/devtools can inspect it. For this private prototype that is acceptable; do not reuse the key as an important password elsewhere.

### 1. Create the Sheet
Create a Google Sheet with a tab named `Tastings`.

Copy the first row from `google-sheet-headers.csv` into row 1 of the sheet.

### 2. Add Apps Script
In the Google Sheet:

- Extensions → Apps Script
- Delete the default code
- Paste the content of `google-apps-script.gs`
- Save

### 3. Deploy the web app
Apps Script:

- Deploy → New deployment
- Type: Web app
- Execute as: Me
- Execute as: Me
- For direct use from GitHub Pages, choose a deployment access setting that does not require an interactive Google sign-in for each POST
- Deploy
- Copy the URL ending in `/exec`

Before deploying, replace `CHANGE_THIS_TO_A_LONG_PRIVATE_KEY` in the script with a long private value. Do not commit your real key to a public GitHub repository.

### 4. Connect the tasting app
Open the tasting app:

- Settings
- Paste the Apps Script Web App URL
- Paste the same private export key
- Choose **Save on This Device**

These values remain local to that browser/device and are not added to GitHub. Use **Remove Google Sheets Connection** in Settings to delete them from the device.

At the end of a tasting use **Export to Google Sheets**.

The browser first stores everything locally. If the phone is offline, nothing is lost; export later when online.

## Two tasters / two phones

Each person chooses their own taster name. Each exported wine becomes one row per taster.

If both devices use the same:

- Date
- Winery / tasting name
- Location
- Wine name
- Vintage

then the app derives the same `Session ID` and `Wine ID` for both. Their rows remain separate because `Record ID` also contains the taster.

## Note about Google export

The browser sends the data with a simple cross-origin POST to the Apps Script web app. Because this prototype uses `no-cors`, the browser cannot read back a confirmation response from Google. The app therefore marks a row as “Sent” after the POST is dispatched. Re-exporting is safe because the Apps Script uses `Record ID` to update matching rows.

## Data location

Tastings are stored in the browser's `localStorage`. Deleting website data/browser storage can delete local tastings, so Google Sheets export is the practical backup for this prototype.

## Version

0.7.0 — each tasting is kept as a separate local session; the home/history screens show all saved tastings and pending exports. Multiple winery visits can be stored offline and exported together later with **Export all pending**.

## v0.6 save flow

Each wine keeps its own unique local ID. At the end of a tasting you can use **Save & Add Next Wine** to save the current wine and open a fresh wine record, or **Save & Finish** to return to the session summary. The session summary marks records as Draft, Saved locally, or Sent.


## v0.7 travel / multi-session flow

Starting **New Tasting** always appends a new local session and does not replace earlier tastings. **Saved Tastings** lists all sessions on the device. Saved wines that have not yet been sent to Google Sheets are marked as pending. When back online, **Export all pending** sends pending saved wines from every tasting session in one batch. Exporting does not delete local tastings.
