import { spawnSync } from "child_process";

const sid = "1KGiqF_fUYNQRLcSaoQVGIbHUL353TjhSmxqfbKvB4sY";

function gws(args: string[], jsonBody?: unknown) {
  const allArgs = [...args];
  if (jsonBody !== undefined) allArgs.push("--json", JSON.stringify(jsonBody));
  const result = spawnSync("gws", allArgs, { encoding: "utf-8" });
  const out = result.stdout.trim();
  const jsonStart = out.indexOf("{");
  console.log(out.slice(jsonStart >= 0 ? jsonStart : 0));
}

const today = new Date().toISOString().split("T")[0];

// Insert today row above header
gws(
  ["sheets", "spreadsheets", "batchUpdate",
    "--params", JSON.stringify({ spreadsheetId: sid })],
  { requests: [
    { insertRange: { range: { sheetId: 0, startRowIndex: 3, endRowIndex: 4 }, shiftDimension: "ROWS" } }
  ]}
);

// Write legend to Schedule tab
gws(
  ["sheets", "spreadsheets", "values", "update",
    "--params", JSON.stringify({ spreadsheetId: sid, range: "Schedule!A1:J4", valueInputOption: "USER_ENTERED" })],
  { values: [
    ["NURSE SCHEDULE", "Run 'bun run sync' to optimize. Constraints preserved; optimizer fills blanks."],
    ["Cell options:", "(blank)=available", "OFF=unavailable", "SICK=sick", "VAC=vacation", "PTO=request off (soft)", "WANT=preferred shift", "1=fixed shift 1", "2=fixed shift 2"],
    ["", "Past dates frozen. Edit cell B4 (Today:) to change cutoff.", "", "", "", "", "", "", "", ""],
    ["Today:", today, "", "", "", "", "", "", "", ""],
  ]}
);

// Write Config tab: legend + parameters
gws(
  ["sheets", "spreadsheets", "values", "update",
    "--params", JSON.stringify({ spreadsheetId: sid, range: "Config!A1:C10", valueInputOption: "USER_ENTERED" })],
  { values: [
    ["OPTIMIZER CONFIG", "Edit values to adjust solver behavior. Run sync after changes."],
    ["Parameter", "Value", "Description"],
    ["requestedOffPenalty", 20, "Cost when a nurse who requested off is still assigned"],
    ["requestedShiftBonus", -15, "Bonus (negative) when a nurse gets a shift they want"],
    ["nonPreferredDayPenalty", 10, "Cost per shift when nurse works a non-preferred day-of-week"],
    ["holidaySpreadPenalty", 100, "Extra cost per holiday shift worked (spreads holidays)"],
    ["lastHolidayPenalty", 50, "Extra cost if nurse already worked last holiday period"],
    ["clumpingBonus", -10, "Negative = bonus for consecutive days (promotes streaks)"],
    ["", "", ""],
    ["Note:", "consecutiveShiftsPenalty and coveragePenalty are defined in code but unused."],
  ]}
);

// Write nurse day preferences to Config tab
gws(
  ["sheets", "spreadsheets", "values", "update",
    "--params", JSON.stringify({ spreadsheetId: sid, range: "Config!E1:G10", valueInputOption: "USER_ENTERED" })],
  { values: [
    ["NURSE DAY PREFERENCES", "Comma-separated day numbers (0=Sun, 1=Mon, ..., 6=Sat)", ""],
    ["Nurse", "Preferred Days", ""],
    ["Alice", "", ""],
    ["Bethany", "", ""],
    ["Catherine", "", ""],
    ["Diana", "", ""],
    ["Elise", "", ""],
    ["Fatima", "", ""],
    ["Gwen", "", ""],
  ]}
);

console.log("Done");
