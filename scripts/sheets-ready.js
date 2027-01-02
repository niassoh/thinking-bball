// Whether Ben's nightly has filled his DEV stats sheet and team sheet today. Both read tables
// it writes each morning (not pbpstats as they reload), and when it's done it puts the day
// and how it went in their data_nightly_check tab: read before then, they still hold
// yesterday (the test site on 2027-01-02, read at 6:20; his tables came after 6:25).
//   node scripts/sheets-ready.js <sheet id> ...
// Exits 1 until every sheet has today's line. One that isn't OK still counts, as the rest of
// its data is new: its text is printed for the alert.
const path = require('path')

// The tab's rows (a header, then date | word | text | details) on a day (YYYY-MM-DD, here):
// null if it isn't there yet, '' if it went well, else what it said.
const statusOn = (rows, today) => {
  const row = (rows || []).slice(1).find(r => r[0] === today)
  if (!row) return null
  return row[1] === 'OK' ? '' : row.slice(1, 3).join(': ').replace(/\s+/g, ' ')
}

const main = async () => {
  const { google } = require('googleapis')
  const auth = new google.auth.GoogleAuth({ keyFile: path.join(__dirname, '..', 'privatekey.json'), scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] })
  const sheets = google.sheets({ version: 'v4', auth: await auth.getClient() })
  const today = new Date().toLocaleDateString('en-CA')
  const found = await Promise.all(process.argv.slice(2).map(async spreadsheetId =>
    statusOn((await sheets.spreadsheets.values.get({ spreadsheetId, range: 'data_nightly_check!A1:D20' })).data.values, today)))
  if (!found.length || found.includes(null)) process.exit(1)
  console.log([...new Set(found.filter(Boolean))].join('; '))
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1) })

module.exports = { statusOn }
