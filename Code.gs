const PROGRAM = Object.freeze({
  attendanceRange: "'Master'!A:AT",
  title: 'School Counselor Professional Learning Semester 1 2026-2027 SCECH Program',
  timeZone: 'America/New_York',
  registrationDeadline: '2026-12-18',
  registrationClosesAt: '2026-12-19T00:00:00-05:00',
  registrationDateLabel: 'Friday, December 18, 2026',
  processingWindow: 'early January',
  picHelpUrl: 'https://mdoe.state.mi.us/moecs/publiccredentialsearch.aspx',
  lookupEmail: 'sean.dougherty@oakland.k12.mi.us',
  registrationEmail: 'EMRegistration@oakland.k12.mi.us',
});

const CREDIT_TYPES = ['general', 'college', 'career', 'military'];

const SERIES = [
  { name: 'School Counselor Forum Sessions', code: 'SCF', general: 'SCF Gen', college: 'SCF Col', career: 'SCF Car', military: 'SCF Mil' },
  { name: 'School Counselor Speaker Sessions', code: 'SCSS', general: 'SCSS Gen', college: 'SCSS Col', career: 'SCSS Car', military: 'SCSS Mil' },
  { name: 'Career Development Practitioners Meetings', code: 'CDP', career: 'CDP Car' },
  { name: 'Collaborative Career Readiness Sessions', code: 'CCR', career: 'CCR Car' },
  { name: 'School Counselor Leadership Council Sessions', code: 'SCLC', general: 'SCLC Gen' },
  { name: 'New Counselor Academy Sessions', code: 'NCA', general: 'NCA Gen', college: 'NCA Col' },
  { name: 'Alternative Education School Counselors Network Sessions', code: 'AEC', general: 'AEC Gen', college: 'AEC Col', career: 'AEC Car' },
  { name: 'OCTA EDP and Transition Planning Sessions', code: 'OCTA', career: 'OCTA Car' },
];

function doGet() {
  const page = HtmlService.createTemplateFromFile('Index');
  page.program = { ...PROGRAM, registrationUrl: requiredScriptProperty_('REGISTRATION_URL') };
  page.sessionTypes = SERIES.map(series => series.name);
  page.closesAt = Date.parse(PROGRAM.registrationClosesAt);
  page.registrationStatus = registrationStatus_(new Date());
  return page.evaluate()
    .setTitle('SCECH Lookup Tool | Oakland Schools')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function lookupScechs(picInput) {
  const checkSetup = picInput === undefined;
  const pic = typeof picInput === 'string' ? picInput.trim() : '';
  if (!checkSetup && !/^[0-9]{1,12}$/.test(pic)) {
    return { status: 'invalid' };
  }

  try {
    const values = readAttendance_();
    if (checkSetup) {
      attendanceColumns_(values[0]);
      console.info('Lookup setup verified. The Master sheet and its required columns are available.');
      return;
    }
    return findParticipant_(values, pic);
  } catch (error) {
    console.error('SCECH lookup failed. ' + (error instanceof Error ? error.message : String(error)));
    return { status: 'unavailable' };
  }
}

function readAttendance_() {
  const spreadsheetId = requiredScriptProperty_('MASTER_SPREADSHEET_ID');
  if (typeof Sheets === 'undefined') {
    throw new Error('Add the Google Sheets API under Services with the identifier Sheets.');
  }
  const { values = [] } = Sheets.Spreadsheets.Values.get(
    spreadsheetId,
    PROGRAM.attendanceRange,
    { valueRenderOption: 'UNFORMATTED_VALUE' },
  );
  return values;
}

function findParticipant_(values, pic) {
  const [headers, ...rows] = values;
  const columns = attendanceColumns_(headers);
  let match;
  for (const row of rows) {
    const storedPic = String(row[columns.pic] ?? '').trim();
    if (storedPic !== pic) {
      continue;
    }

    const key = String(row[columns.participantKey] ?? '').trim().toLowerCase();
    const initials = String(row[columns.initials] ?? '').trim();
    if (!key || !/^(?:\p{L}\p{M}*\.){2}$/u.test(initials)) {
      continue;
    }

    const participant = projectParticipant_(row, columns, initials);
    if (match && (match.key !== key || JSON.stringify(match.participant) !== JSON.stringify(participant))) {
      return { status: 'noMatch' };
    }
    match = { key, participant };
  }

  return match ? { status: 'found', participant: match.participant } : { status: 'noMatch' };
}

function attendanceColumns_(headers) {
  if (!headers?.length) {
    throw new Error('The Master tab has no attendance headers.');
  }
  const normalized = headers.map(value => String(value ?? '').trim().toLowerCase()
    .replace(/\s+/g, ' ').replace('miltiary', 'military'));
  const column = condition => {
    const index = normalized.findIndex(condition);
    if (index === -1) {
      throw new Error('Required attendance column is missing.');
    }
    return index;
  };
  const named = name => column(value => value === name.toLowerCase());

  return {
    participantKey: named('Unique_Name'),
    pic: named('PIC'),
    initials: named('Initials'),
    totals: Object.fromEntries(CREDIT_TYPES.map(type => [
      type, column(value => value.endsWith(' total ' + type + ' scechs')),
    ])),
    overall: column(value => value.endsWith(' total scechs earned')),
    series: SERIES.map(series => ({
      name: series.name,
      attendance: named('Attended ' + series.code),
      credits: Object.fromEntries(CREDIT_TYPES.filter(type => series[type])
        .map(type => [type, named(series[type])])),
    })),
  };
}

function projectParticipant_(row, columns, initials) {
  const totals = Object.fromEntries(CREDIT_TYPES.map(type => [type, credits_(row[columns.totals[type]])]));
  const overall = credits_(row[columns.overall]);
  const series = columns.series.map(section => {
    const attendance = String(row[section.attendance] ?? '').trim().toLowerCase();
    if (attendance !== 'yes' && attendance !== 'no') {
      throw new Error('Attendance is missing for a session series.');
    }
    return {
      name: section.name,
      attended: attendance === 'yes',
      credits: Object.fromEntries(Object.entries(section.credits)
        .map(([type, index]) => [type, credits_(row[index])])),
    };
  });
  for (const type of CREDIT_TYPES) {
    const seriesTotal = series.reduce((sum, section) => sum + (section.credits[type] ?? 0), 0);
    if (!creditsMatch_(totals[type], seriesTotal)) {
      throw new Error('A credit type total does not match its series amounts.');
    }
  }
  if (!creditsMatch_(overall, Object.values(totals).reduce((sum, number) => sum + number, 0))) {
    throw new Error('Overall credits do not match credit type totals.');
  }

  return { initials, totals, overall, series };
}

function credits_(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error('Invalid credit quantity.');
  }
  return value;
}

function creditsMatch_(first, second) {
  return Math.abs(first - second) < 1e-8;
}

function requiredScriptProperty_(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name)?.trim();
  if (!value) {
    throw new Error('Set the ' + name + ' script property in Project Settings.');
  }
  return value;
}

function registrationStatus_(now) {
  if (now.getTime() >= Date.parse(PROGRAM.registrationClosesAt)) {
    return { closed: true, message: 'Registration for SCECHs is closed' };
  }

  const today = Utilities.formatDate(now, PROGRAM.timeZone, 'yyyy-MM-dd');
  const daysLeft = (Date.parse(PROGRAM.registrationDeadline) - Date.parse(today)) / 86400000;
  if (daysLeft <= 0) {
    return { closed: false, message: 'Registration closes today' };
  }
  return { closed: false, message: daysLeft === 1 ? '1 day left to register' : daysLeft + ' days left to register' };
}
