/**
 * WATW Tasting Companion -> Google Sheets receiver
 *
 * Setup:
 * 1. Create a Google Sheet and copy the header row from google-sheet-headers.csv.
 * 2. Extensions -> Apps Script.
 * 3. Paste this script.
 * 4. Replace EXPORT_KEY with a long private value and keep it out of GitHub.
 * 5. Deploy -> New deployment -> Web app.
 * 6. Execute as: Me. For a direct GitHub-Pages POST, the web app must be callable without an interactive Google sign-in.
 * 7. Copy the /exec URL and the same export key into the app under Settings.
 */
const SHEET_NAME = 'Tastings';
const EXPORT_KEY = 'CHANGE_THIS_TO_A_LONG_PRIVATE_KEY';

function doPost(e) {
  try {
    if (!e || !e.parameter || e.parameter.key !== EXPORT_KEY) {
      throw new Error('Unauthorized');
    }

    const data = JSON.parse(e.parameter.payload || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    const lastCol = sheet.getLastColumn();
    if (lastCol === 0) throw new Error('Header row is missing. Add the headers first.');

    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    const recordIdCol = headers.indexOf('Record ID') + 1;
    if (!recordIdCol) throw new Error('A "Record ID" column is required.');

    const rowValues = headers.map(h => data[h] ?? '');
    const recordId = String(data['Record ID'] || '');
    if (!recordId) throw new Error('Record ID is missing.');

    let targetRow = null;
    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      const ids = sheet.getRange(2, recordIdCol, lastRow - 1, 1).getValues().flat().map(String);
      const idx = ids.indexOf(recordId);
      if (idx >= 0) targetRow = idx + 2;
    }

    if (targetRow) {
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    return ContentService.createTextOutput(JSON.stringify({ok:true, recordId, updated:!!targetRow}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ok:false, error:String(err)}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
