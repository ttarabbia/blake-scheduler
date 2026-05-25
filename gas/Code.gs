function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Blake Scheduler')
    .addItem('Run Sync', 'runSync')
    .addToUi();
}

function runSync() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Config');
  if (!sheet) {
    SpreadsheetApp.getUi().alert('Config tab not found.');
    return;
  }
  sheet.getRange('B10').setValue(new Date().toISOString());
}
