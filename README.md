# Oakland Schools SCECH Lookup

The web app reads the 2026–2027 Batch 1 `Master` tab through the read-only Google Sheets API. It displays initials, totals by credit type, and attendance and eligible credits by series for an exact PIC match. The registration section switches to “Registration for SCECHs is closed” at 12:00 a.m. Eastern on December 19, 2026.

## Set up the Apps Script project

1. Create a standalone project at [script.google.com](https://script.google.com/) with the Oakland Schools account that will deploy the tool. That account needs access to the current master spreadsheet.
2. Replace the project's `Code.gs` with the file in this repository. Add an **HTML** file named `Index` and paste in `Index.html`.
3. In **Project Settings**, add these two **Script properties**.
   - `MASTER_SPREADSHEET_ID` takes the ID between `/d/` and `/edit` in the current master spreadsheet's URL.
   - `REGISTRATION_URL` takes the full Oakland Schools registration link from the program directions, including its query string.
4. In **Project Settings**, turn on **Show “appsscript.json” manifest file in editor**. Replace its contents with the repository's `appsscript.json`. Save and confirm **Sheets** appears under **Services**. If the project uses a standard Google Cloud project, enable the Google Sheets API in that project.
5. In the editor, select `verifyLookupSetup_` from the function menu and click **Run**. Approve the read-only Sheets scope if prompted. The **Execution log** should say it could read the Master sheet and its required columns. If setup fails, the log shows the error without requiring a participant PIC.
6. In **Deploy → New deployment**, choose **Web app**. Set **Execute as** to **Me** so the app uses your access to the master sheet. For PIC-only access without a sign-in prompt, select **Anyone** if your organization's Workspace settings offer it.
7. Deploy and open the `/exec` URL. Test a PIC you have permission to use and check initials, the category and overall totals, and the series against the master tab. Check the registration link, then verify in a signed-out browser that the URL works for participants.

The lookup uses the master sheet's calculated totals, including the added NCA and AEC College credits and the added OCTA Career credits. It also checks that those totals match the per-series numbers before displaying them. Identical duplicate records for the same participant appear once. Missing or conflicting records use the lookup help message.

For another batch, update the two script properties for its spreadsheet and registration link, and update `PROGRAM` in `Code.gs` with the program title, attendance range, and Eastern deadline. Update `SERIES` if the available session series or credit columns change. The attendance range must include all required data columns. To publish edits to an existing URL, edit its deployment and select a new version.
