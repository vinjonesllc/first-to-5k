/**
 * First to $5K — leaderboard data service (Google Apps Script).
 * Lives inside one Google Sheet in the organizer's Google account.
 * Public page reads it; each competitor (or their AI agent) writes with a private code.
 * No secrets live in this file. Codes live only in the Sheet.
 */
var SITE = 'https://vinjonesllc.github.io/first-to-5k/';
var START = '2027-01-04';            // Day 1 of Month 1
var ROOMS = 15;
var COMP_HEAD = ['room','code','private_link','first','business','website','tagline','description','industry','color','updated','layout'];
var DAY_HEAD  = ['received','room','date','income_today','expenses_today','month_income','month_expenses','month_net_profit','spent_from_500','cash_on_hand','unconfirmed','milestones'];
var INDUSTRIES = ['software','ecommerce','education','food','creative','services','health','pets','home','media'];
var LIMITS = {first:30,business:60,website:200,tagline:100,description:1200,milestones:200};

/* ---------- one-time setup: run this once from the editor ---------- */
function setup() {
  var ss = SpreadsheetApp.getActive();
  var c = ss.getSheetByName('Competitors') || ss.insertSheet('Competitors');
  var d = ss.getSheetByName('Daily') || ss.insertSheet('Daily');
  if (c.getLastRow() === 0) {
    c.appendRow(COMP_HEAD);
    for (var i = 1; i <= ROOMS; i++) {
      var code = newCode_();
      c.appendRow([i, code, SITE + 'me.html?code=' + code, '', '', '', '', '', '', '', '']);
    }
    c.setFrozenRows(1);
  }
  if (d.getLastRow() === 0) { d.appendRow(DAY_HEAD); d.setFrozenRows(1); }
  var s1 = ss.getSheetByName('Sheet1'); if (s1 && ss.getSheets().length > 2) ss.deleteSheet(s1);
}
function newCode_() {
  var a = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
  for (var i = 0; i < 12; i++) s += a.charAt(Math.floor(Math.random() * a.length));
  return s;
}

/* ---------- web entry points ---------- */
function doGet(e)  { return handle_(e && e.parameter || {}); }
function doPost(e) {
  var p = (e && e.parameter) || {};
  try { if (e && e.postData && e.postData.contents && e.postData.contents.charAt(0) === '{') { var j = JSON.parse(e.postData.contents); for (var k in j) p[k] = j[k]; } } catch (err) {}
  return handle_(p);
}
function handle_(p) {
  var out;
  try {
    ensureHeaders_();
    var a = String(p.action || 'board');
    if (a === 'board') out = board_();
    else if (a === 'me') out = me_(p);
    else if (a === 'update') out = update_(p);
    else if (a === 'post') out = post_(p);
    else out = {ok:false, error:'Unknown action. Use board, me, update or post.'};
  } catch (err) { out = {ok:false, error:String(err.message || err)}; }
  var body = JSON.stringify(out);
  if (p.callback && /^[A-Za-z_$][\w$]{0,40}$/.test(p.callback)) return ContentService.createTextOutput(p.callback + '(' + body + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- helpers ---------- */
function ensureHeaders_() {   // adds columns introduced by newer versions of this script
  var sh = SpreadsheetApp.getActive().getSheetByName('Competitors'); if (!sh) return;
  var h = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
  COMP_HEAD.forEach(function (k, i) { if (h[i] !== k && h.indexOf(k) < 0) sh.getRange(1, i + 1).setValue(k); });
}
function sheets_() { var ss = SpreadsheetApp.getActive(); return {c: ss.getSheetByName('Competitors'), d: ss.getSheetByName('Daily')}; }
function rows_(sh) { var v = sh.getDataRange().getValues(); var h = v.shift(); return v.map(function (r, i) { var o = {_row: i + 2}; h.forEach(function (k, j) { o[k] = r[j]; }); return o; }); }
function tz_() { return Session.getScriptTimeZone(); }
function ymd_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-MM-dd'); }
function today_() { return ymd_(new Date()); }
function dstr_(v) { return (v instanceof Date) ? ymd_(v) : String(v || ''); }
function clean_(v, n) { var t = String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, n); return /^[=+\-@]/.test(t) ? "'" + t : t; }
function num_(v) { if (v === '' || v == null) return null; var n = Number(String(v).replace(/[$,\s]/g, '')); if (!isFinite(n)) throw new Error('Not a number: ' + v); return Math.round(n * 100) / 100; }
function findByCode_(code) {
  code = String(code || '').trim();
  if (code.length < 8) throw new Error('Missing or wrong code.');
  var r = rows_(sheets_().c).filter(function (x) { return String(x.code) === code; })[0];
  if (!r) throw new Error('Missing or wrong code.');
  return r;
}
function addMonths_(ymd, n) { var p = ymd.split('-').map(Number); var d = new Date(Date.UTC(p[0], p[1] - 1 + n, p[2])); return d.toISOString().slice(0, 10); }
function monthStart_(t) { if (t < START) return null; var m = 0; while (addMonths_(START, m + 1) <= t) m++; return {n: m + 1, start: addMonths_(START, m)}; }
function weekStart_(t) { var p = t.split('-').map(Number); var d = new Date(Date.UTC(p[0], p[1] - 1, p[2])); var dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow); return d.toISOString().slice(0, 10); }
function publicRow_(r) { return {layout: String(r.layout || ''), room: r.room, first: r.first, business: r.business, website: r.website, tagline: r.tagline, description: r.description, industry: r.industry, color: r.color, updated: r.updated ? dstr_(r.updated) : ''}; }

/* ---------- board: public data, no codes ---------- */
function board_() {
  var s = sheets_(), t = today_(), ms = monthStart_(t), ws = weekStart_(t);
  var comps = rows_(s.c).filter(function (r) { return String(r.first).trim(); });
  var latest = {};                                   // room|date -> last row
  rows_(s.d).forEach(function (r) { latest[r.room + '|' + dstr_(r.date)] = r; });
  var agg = {};
  Object.keys(latest).forEach(function (k) {
    var r = latest[k], dt = dstr_(r.date), a = agg[r.room] || (agg[r.room] = {today:[0,0], week:[0,0], month:[0,0], total:[0,0], last:null});
    var inc = Number(r.income_today) || 0, exp = Number(r.expenses_today) || 0;
    if (dt > t) return;
    a.total[0] += inc; a.total[1] += exp;
    if (dt === t) { a.today[0] += inc; a.today[1] += exp; }
    if (dt >= ws) { a.week[0] += inc; a.week[1] += exp; }
    if (ms && dt >= ms.start) { a.month[0] += inc; a.month[1] += exp; }
    if (!a.last || dt > a.last.date) a.last = {date: dt, spent_from_500: r.spent_from_500, cash_on_hand: r.cash_on_hand, unconfirmed: r.unconfirmed, milestones: r.milestones};
  });
  return {ok: true, today: t, month: ms ? ms.n : 0, start: START, competitors: comps.map(function (r) {
    var o = publicRow_(r), a = agg[r.room] || {today:[0,0], week:[0,0], month:[0,0], total:[0,0], last:null};
    o.today = a.today; o.week = a.week; o.month = a.month; o.total = a.total; o.last = a.last; return o; })};
}

/* ---------- me: one competitor's own record ---------- */
function me_(p) {
  var r = findByCode_(p.code), s = sheets_();
  var recent = rows_(s.d).filter(function (x) { return String(x.room) === String(r.room); }).slice(-14).map(function (x) {
    var o = {date: dstr_(x.date)}; DAY_HEAD.slice(3).forEach(function (k) { o[k] = x[k]; }); return o; });
  var o = publicRow_(r); o.recent = recent; return {ok: true, me: o};
}

/* ---------- update: business details ---------- */
function update_(p) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var r = findByCode_(p.code), sh = sheets_().c, changed = [];
    ['first','business','website','tagline','description'].forEach(function (k) {
      if (p[k] != null && p[k] !== '') { var v = clean_(p[k], LIMITS[k]); if (k === 'first') v = v.split(/\s+/)[0]; if (k === 'website' && v && !/^https?:\/\//i.test(v)) v = 'https://' + v; sh.getRange(r._row, COMP_HEAD.indexOf(k) + 1).setValue(v); changed.push(k); }
    });
    if (p.industry) { var ind = String(p.industry).toLowerCase().trim(); if (INDUSTRIES.indexOf(ind) < 0) throw new Error('industry must be one of: ' + INDUSTRIES.join(', ')); sh.getRange(r._row, COMP_HEAD.indexOf('industry') + 1).setValue(ind); changed.push('industry'); }
    if (p.color) { var col = String(p.color).trim(); if (!/^#?[0-9a-f]{6}$/i.test(col)) throw new Error('color must look like #1a2b3c'); if (col[0] !== '#') col = '#' + col; sh.getRange(r._row, COMP_HEAD.indexOf('color') + 1).setValue(col); changed.push('color'); }
    if (p.layout != null && p.layout !== '') { var lay = String(p.layout).toLowerCase().replace(/\s+/g, ''); if (!/^[a-z0-9=;,\-]{1,200}$/.test(lay)) throw new Error('layout looks wrong. Example: desk=corner-left;window=left;items=conference,plants;props=1'); sh.getRange(r._row, COMP_HEAD.indexOf('layout') + 1).setValue(lay); changed.push('layout'); }
    if (!changed.length) throw new Error('Nothing to update. Send at least one of: first, business, website, tagline, description, industry, color, layout.');
    sh.getRange(r._row, COMP_HEAD.indexOf('updated') + 1).setValue(new Date());
    return {ok: true, room: r.room, updated: changed};
  } finally { lock.releaseLock(); }
}

/* ---------- post: daily money numbers ---------- */
function post_(p) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var r = findByCode_(p.code);
    var date = String(p.date || today_()).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date must look like 2027-01-04');
    if (date > today_()) throw new Error('date cannot be in the future');
    var inc = num_(p.income_today), exp = num_(p.expenses_today);
    if (inc == null || exp == null) throw new Error('income_today and expenses_today are required (use 0 if none).');
    if (inc < 0 || exp < 0) throw new Error('Use positive numbers. Refunds count as expenses.');
    var unc = /^(y|yes|true|1)$/i.test(String(p.unconfirmed || '').trim()) ? 'yes' : 'no';
    sheets_().d.appendRow([new Date(), r.room, date, inc, exp, num_(p.month_income), num_(p.month_expenses), num_(p.month_net_profit), num_(p.spent_from_500), num_(p.cash_on_hand), unc, clean_(p.milestones, LIMITS.milestones)]);
    return {ok: true, room: r.room, date: date, net_profit_today: Math.round((inc - exp) * 100) / 100};
  } finally { lock.releaseLock(); }
}
