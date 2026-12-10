const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;

let bookings = [];

// Stripe webhook must receive raw body before JSON parsing.
require("./citywide-booking-routes")(app);
app.use(express.json());
 
// Anonymous AI referral engagement telemetry; no customer details or raw URLs.
let aiWindow = 0, aiCount = 0;
const aiActions = new Set(["landing","phone_click","booking_start","quote_submitted"]);
const aiTotals = Object.fromEntries([...aiActions].map(a => [a,0]));
const aiStarted = new Date().toISOString();
const aiDaily = new Map();
const crypto = require("node:crypto");
const aiSessions = new Map();
let aiLoginWindow=0, aiLoginCount=0;
const aiBase="/admin/ai-analytics";
function aiPrivateHeaders(res) {
  res.set({"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
}
function aiLoginPage(res,message,status=200) {
  aiPrivateHeaders(res);
  const csrf = crypto.randomBytes(32).toString("hex");
  res.cookie("cw_ai_csrf",csrf,{httpOnly:true,secure:true,sameSite:"strict",path:aiBase,maxAge:600000});
  return res.status(status).type("html").send('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Citywide Analytics Login</title><style>*{box-sizing:border-box}body{margin:0;background:#eef3f8;color:#12304c;font:16px system-ui;display:grid;min-height:100vh;place-items:center;padding:20px}main{background:white;border-radius:20px;padding:28px;width:100%;max-width:420px;box-shadow:0 12px 40px #12304c22}small{color:#456}input,button{display:block;width:100%;padding:14px;margin:8px 0 18px;border-radius:10px;border:1px solid #bac8d6;font:inherit}button{background:#07365c;color:white;font-weight:bold}p{line-height:1.5}</style></head><body><main><small>CITYWIDE ROADSIDE LOCK &amp; KEY</small><h1>AI Analytics</h1><p>'+message+'</p><form method="post" action="/admin/ai-analytics/login"><input type="hidden" name="csrf" value="'+csrf+'"><label>Owner password<input type="password" name="password" autocomplete="current-password" required maxlength="512"></label><button type="submit">Sign in</button></form></main></body></html>');
}
function aiDashboardAuth(req,res,next) {
  aiPrivateHeaders(res);
  const secret=process.env.AI_ANALYTICS_PASSWORD;
  if (!secret || secret.length<16) return aiLoginPage(res,"Owner password configuration is incomplete. Check the Render environment setting.",503);
  const cookie=(req.get("cookie")||"").match(/(?:^|;\\s*)cw_ai_session=([a-f0-9]{64})(?:;|$)/);
  const session=cookie&&aiSessions.get(cookie[1]);
  const version=crypto.createHash("sha256").update(secret).digest("hex");
  if(session&&session.expires>Date.now()&&session.version===version) return next();
  return aiLoginPage(res,"Enter your existing private dashboard password.");
}
app.post(aiBase+"/login",express.urlencoded({extended:false,limit:"2kb"}),(req,res)=>{
  aiPrivateHeaders(res);
  const origin=req.get("origin");
  if(origin && origin !== "null" && !["https://citywidelockandkey.com","https://www.citywidelockandkey.com","https://citywide-dashboard-home-services.onrender.com"].includes(origin)) return aiLoginPage(res,"Open the dashboard directly and try again.",403);
  const csrfCookie=(req.get("cookie")||"").match(/(?:^|;\s*)cw_ai_csrf=([a-f0-9]{64})(?:;|$)/);
  const csrfBody=req.body && req.body.csrf;
  if(!csrfCookie || typeof csrfBody!=="string" || !/^[a-f0-9]{64}$/.test(csrfBody) || !crypto.timingSafeEqual(Buffer.from(csrfBody),Buffer.from(csrfCookie[1]))) return aiLoginPage(res,"Your login page expired or cookies are disabled. Please try again.",403);
  const secret=process.env.AI_ANALYTICS_PASSWORD;
  if(!secret||secret.length<16)return aiLoginPage(res,"Owner password configuration is incomplete.",503);
  const minute=Math.floor(Date.now()/60000);
  if(minute!==aiLoginWindow){aiLoginWindow=minute;aiLoginCount=0;}
  if(++aiLoginCount>10)return aiLoginPage(res,"Too many attempts. Try again in a minute.",429);
  const hash=s=>crypto.createHash("sha256").update(s).digest();
  const password=typeof req.body.password==="string"?req.body.password:"";
  if(!crypto.timingSafeEqual(hash(password),hash(secret)))return aiLoginPage(res,"Password incorrect. Please try again.",401);
  for(const [key,val] of aiSessions)if(val.expires<=Date.now())aiSessions.delete(key);
  if(aiSessions.size>=100)aiSessions.delete(aiSessions.keys().next().value);
  const token=crypto.randomBytes(32).toString("hex");
  aiSessions.set(token,{expires:Date.now()+8*3600000,version:hash(secret).toString("hex")});
  res.cookie("cw_ai_session",token,{httpOnly:true,secure:true,sameSite:"strict",path:aiBase,maxAge:8*3600000});
  res.redirect(303,aiBase);
});
require("./citywide-visitor-alerts")(app, aiDashboardAuth);
require("./citywide-lead-center")(app, aiDashboardAuth);

app.get(aiBase+"/appointments", aiDashboardAuth, (req,res)=>{
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let jobs, balance;
  try { const data=JSON.parse(process.env.CITYWIDE_APPOINTMENTS_JSON||"{}"); jobs=data.jobs||[]; balance=data.balance; } catch { return res.status(503).send("Appointment configuration unavailable."); }
  const money=n=>Number(n).toLocaleString("en-US",{style:"currency",currency:"USD"});
  const total=jobs.reduce((s,j)=>s+Number(j.amount),0);
  const days=[...new Set(jobs.map(j=>j.date))].sort();
  const cards=days.map(day=>'<h2>'+esc(new Date(day+"T12:00:00-05:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",timeZone:"America/New_York"}))+'</h2>'+jobs.filter(j=>j.date===day).map(j=>'<article><div class="top"><b>'+esc(j.time)+'</b><strong>'+money(j.amount)+'</strong></div><h3>'+esc(j.name)+'</h3><p>'+esc(j.address)+'</p><p>'+esc(j.service)+'</p>'+(j.phone?'<p><a href="tel:'+esc(j.phone)+'">Call customer</a></p>':'')+'<a href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(j.address)+'">Directions</a></article>').join("")).join("");
  res.type("html").send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Citywide Appointments</title><style>*{box-sizing:border-box}body{font:16px system-ui;margin:0;background:#eef3f8;color:#12304c}main{max-width:760px;margin:auto;padding:20px}header,article,section{padding:20px;border-radius:16px;margin-bottom:14px}header{background:#07365c;color:white}article,section{background:white;border:1px solid #d9e3ed}h1,h3{margin:8px 0}p{line-height:1.5}.top{display:flex;justify-content:space-between;gap:12px}strong{color:#08784d}a{color:#145b91}header a{color:white}small{opacity:.85}</style><main><header><small>CITYWIDE · PRIVATE OWNER DASHBOARD</small><h1>Appointments &amp; Calendar</h1><p>December 10–11, 2026 · Eastern time</p><a href="'+aiBase+'">Back to dashboard</a></header><section><small>Scheduled revenue · '+jobs.length+' jobs</small><h2>'+money(total)+'</h2></section>'+cards+(balance?'<section><h2>Outstanding collection</h2><p>'+esc(balance.description)+'</p><p>Estimated gross: '+money(balance.amount)+' · Discount pending</p><p>Confirm original invoice before collecting.</p><h3>Potential collections before discount: '+money(total+Number(balance.amount))+'</h3></section>':'')+'</main></html>');
});

app.get("/admin/ai-analytics", aiDashboardAuth, (req,res) => {
  const labels = {landing:"ChatGPT referral visits",phone_click:"Phone clicks",booking_start:"Booking clicks",quote_submitted:"Quote submissions"};
  const cards = [...aiActions].map(a=>'<article><small>'+labels[a]+'</small><strong>'+aiTotals[a]+'</strong></article>').join("");
  const rows = [...aiDaily.entries()].reverse().map(([day,counts])=>'<tr><td>'+day+'</td>'+[...aiActions].map(a=>'<td>'+counts[a]+'</td>').join("")+'</tr>').join("");
  res.set("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  res.type("html").send('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="60"><title>Citywide AI Analytics</title><style>*{box-sizing:border-box}body{margin:0;background:#eef3f8;color:#12304c;font:16px system-ui}main{max-width:1050px;margin:auto;padding:28px}header{background:#07365c;color:white;padding:28px;border-radius:18px}h1{margin:8px 0}small{font-size:14px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin:24px 0}article,section{background:white;border:1px solid #d9e3ed;border-radius:16px;padding:22px}article strong{display:block;font-size:42px;margin-top:10px}section{overflow:auto}table{width:100%;border-collapse:collapse;text-align:right}td,th{padding:12px;border-bottom:1px solid #d9e3ed;white-space:nowrap}td:first-child,th:first-child{text-align:left}p{line-height:1.6}a{color:#145b91}</style></head><body><main><header><small>CITYWIDE ROADSIDE LOCK &amp; KEY · PRIVATE OWNER REPORT</small><h1>AI customer analytics</h1><p>ChatGPT referral engagement · refreshes every minute</p></header><div class="grid">'+cards+'</div><section><h2>Daily activity (UTC)</h2><table><thead><tr><th>Date</th><th>Visits</th><th>Phone</th><th>Booking</th><th>Quotes</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5">No events recorded since startup.</td></tr>')+'</tbody></table><p>Counting since '+aiStarted+'. These are event counts, not unique people or completed calls. Counts reset when the service restarts; older events may remain in Render logs. Referrals without recognizable attribution are not counted. Events are browser-reported and not independently verified sales.</p></section><p><a href="/admin/ai-analytics/appointments">Appointments &amp; Calendar</a> · <a href="/admin/ai-analytics/leads">AI Lead Command Center</a> · <a href="/admin/ai-analytics/alerts">🚨 Live visitor alerts</a> · <a href="/admin/ai-analytics">Refresh report</a></p></main></body></html>');
});

app.post("/api/ai-engagement", (req, res) => {
  const allowedOrigins = ["https://citywidelockandkey.com","https://www.citywidelockandkey.com","https://citywide-dashboard-home-services.onrender.com"];
  if (!allowedOrigins.includes(req.get("origin"))) return res.sendStatus(403);
  const action = req.body && req.body.action;
  if (!aiActions.has(action) || req.body.source !== "chatgpt") return res.sendStatus(400);
  const minute = Math.floor(Date.now() / 60000);
  if (minute !== aiWindow) { aiWindow = minute; aiCount = 0; }
  if (++aiCount > 120) return res.sendStatus(429);
  aiTotals[action]++;
  const day = new Date().toISOString().slice(0,10);
  if (!aiDaily.has(day)) aiDaily.set(day,Object.fromEntries([...aiActions].map(a=>[a,0])));
  aiDaily.get(day)[action]++;
  while (aiDaily.size > 30) aiDaily.delete(aiDaily.keys().next().value);
  console.log(JSON.stringify({event:"citywide_ai_engagement",source:"chatgpt",action,at:new Date().toISOString()}));
  res.sendStatus(204);
});


// Bowie & Crofton $369 keypad installation booking; private notification flow.
require("./citywide-keypad-booking")(app);

app.get(["/bowie-crofton-keypad","/bowie-crofton-keypad/"], (req,res) => {
  res.redirect(301, "/bowie-crofton-keypad.html");
});

// Static files: do not expose the internal ZIP/community page template directly.
app.use((req, res, next) => {
  if (req.path === "/rekey-area-template.html") return res.status(404).end();
  next();
});
app.use(express.static(path.join(__dirname, "public")));

// Health Check
app.get("/health", (req, res) => {
res.json({
ok: true,
service: "citywide-dashboard-home-services"
});
});

// Homepage
app.get("/", (req, res) => {
res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Dedicated Bel Air $39 rekey Google Ads landing page
app.get(["/bel-air", "/bel-air/"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "bel-air.html"));
});

// One distinct, indexable page URL per ZIP code and community for the $39 mobile-only rekey offer.
const promoZipCodes = new Set([
  "21001","21005","21009","21010","21013","21014","21015","21017","21018",
  "21028","21034","21040","21047","21050","21078","21082","21084","21085",
  "21087","21111","21130","21132","21154","21160","21161"
]);
const promoCommunities = {
  "bel-air-north-md": "Bel Air North, MD",
  "bel-air-south-md": "Bel Air South, MD",
  "fallston-md": "Fallston, MD",
  "forest-hill-md": "Forest Hill, MD",
  "abingdon-md": "Abingdon, MD",
  "churchville-md": "Churchville, MD"
};
const rekeyTemplatePath = path.join(__dirname, "public", "rekey-area-template.html");
app.get("/rekey-:area", (req, res, next) => {
  const part = req.params.area;
  const zip = promoZipCodes.has(part);
  const community = promoCommunities[part];
  if (!zip && !community) return next();
  const area = zip ? "ZIP code " + part + ", MD" : community;
  const intro = zip
    ? "For homes, apartments, rentals and businesses in Maryland ZIP code " + part + ", Citywide provides mobile rekeying by appointment. Tell dispatch your address and lock type so we can confirm travel availability, total pricing and the correct keying service before arrival."
    : "For homeowners, rentals, property managers and local businesses in " + community + ", Citywide's mobile locksmith team travels to the property for compatible lock rekeying. Contact dispatch with your street address and lock details for availability and a full quote.";
  const pagePath = "rekey-" + part;
  const metaTitle = "$39 Mobile Rekey " + (zip ? part + " MD" : community) + " | Citywide We Come to You";
  const metaDescription = "$39 rekey special per eligible cylinder in " + area + ". Mobile-only Citywide locksmith comes to your location. Call 443-578-1686.";
  const html = fs.readFileSync(rekeyTemplatePath, "utf8")
    .replaceAll("{{META_TITLE}}", metaTitle)
    .replaceAll("{{META_DESCRIPTION}}", metaDescription)
    .replaceAll("{{CANONICAL_PATH}}", pagePath)
    .replaceAll("{{AREA}}", area)
    .replaceAll("{{INTRO}}", intro);
  res.type("html").send(html);
});

// National Lock Supply Page
app.get("/national-lock-supply", (req, res) => {
res.sendFile(path.join(__dirname, "public", "national-lock-supply.html"));
});

app.get("/national-lock-supply.html", (req, res) => {
res.sendFile(path.join(__dirname, "public", "national-lock-supply.html"));
});

// Booking API
app.post("/api/booking", (req, res) => {
const booking = {
id: Date.now(),
name: req.body.name || "",
phone: req.body.phone || "",
address: req.body.address || "",
service: req.body.service || "",
time: req.body.time || "",
notes: req.body.notes || "",
status: "New",
createdAt: new Date().toISOString()
};

bookings.unshift(booking);

res.json({
success: true,
booking
});
});

// View bookings as JSON
app.get("/api/bookings", (req, res) => {
res.json(bookings);
});

// Simple bookings dashboard
app.get("/admin/bookings", (req, res) => {
let rows = bookings.map(b => `
<tr>
<td>${b.name}</td>
<td>${b.phone}</td>
<td>${b.address}</td>
<td>${b.service}</td>
<td>${b.time}</td>
<td>${b.notes}</td>
<td>${b.status}</td>
</tr>
`).join("");

res.send(`
<!DOCTYPE html>
<html>
<head>
<title>Citywide Bookings</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
body{font-family:Arial;background:#050505;color:white;padding:20px}
h1{color:#d9a021}
table{width:100%;border-collapse:collapse;background:#111}
th,td{border:1px solid #333;padding:10px;text-align:left;font-size:14px}
th{background:#d9a021;color:#000}
</style>
</head>
<body>
<h1>Citywide / NLS Bookings</h1>
<table>
<tr>
<th>Name</th>
<th>Phone</th>
<th>Address</th>
<th>Service</th>
<th>Time</th>
<th>Notes</th>
<th>Status</th>
</tr>
${rows || "<tr><td colspan='7'>No bookings yet.</td></tr>"}
</table>
</body>
</html>
`);
});

// Legacy Google Ads sitelink URLs. Serve real location pages instead of 404s.
app.get(["/aberdeen-md-locksmith", "/fallston-md-locksmith"], (req, res) => {
  const city = req.path.startsWith("/aberdeen") ? "Aberdeen" : "Fallston";
  const title = "Locksmith in " + city + ", MD";
  const description = "Citywide Roadside Lock & Key provides mobile locksmith service in " + city + ", Maryland, including lockouts, rekeying, lock changes and lock installation. Call 443-578-1686 for availability and a quote.";
  const html = fs.readFileSync(path.join(__dirname, "public", "city.html"), "utf8")
    .replace("<title>Citywide Locksmith Service</title>", `<title>${title} | Citywide Roadside Lock & Key</title><meta name="description" content="${description}"><link rel="canonical" href="https://citywidelockandkey.com${req.path}">`)
    .replace('id="pageTitle">Citywide Locksmith Service', `id="pageTitle">${title}`)
    .replace('<p id="pageText"></p>', `<p id="pageText">${description}</p>`);
  res.type("html").send(html);
});

// City Pages
app.get([
"/locksmith-joppa-md",
"/locksmith-fallston-md",
"/locksmith-forest-hill-md",
"/locksmith-belcamp-md",
"/locksmith-riverside-md",
"/locksmith-churchville-md",
"/locksmith-jarrettsville-md",
"/locksmith-white-hall-md",
"/locksmith-darlington-md",
"/locksmith-street-md",
"/locksmith-perry-hall-md",
"/locksmith-nottingham-md",
"/locksmith-parkville-md",
"/locksmith-white-marsh-md",
"/locksmith-towson-md",
"/locksmith-middle-river-md",
"/locksmith-dundalk-md",
"/locksmith-essex-md",
"/locksmith-rosedale-md",
"/locksmith-edgewood-md",
"/locksmith-bel-air-md",
"/locksmith-aberdeen-md",
"/locksmith-havre-de-grace-md",
"/locksmith-abingdon-md",
"/locksmith-baltimore-md",
"/locksmith-baltimore-county-md",
"/locksmith-harford-county-md",
"/car-lockout-edgewood-md",
"/car-lockout-bel-air-md",
"/house-lockout-edgewood-md",
"/rekey-service-bel-air-md",
"/commercial-locksmith-baltimore-md",
"/access-control-baltimore-md"
], (req, res) => {
const words = req.path.slice(1).split("-");
const labels = {md: "MD", havre: "Havre", de: "de", grace: "Grace"};
const title = words.map(word => labels[word] || word[0].toUpperCase() + word.slice(1)).join(" ");
const locality = req.path.startsWith("/locksmith-") ? title.replace(/^Locksmith /, "").replace(/ MD$/, ", MD") : null;
const description = locality ? `Mobile locksmith in ${locality}: car and house lockouts, car key replacement, rekeying, lock changes, smart lock installation, commercial locks and access control. Call 443-578-1686 to confirm availability and pricing.` : `Citywide Roadside Lock & Key provides ${title} service. Call 443-578-1686 for mobile locksmith help, lockouts, rekeying and lock replacement.`;
const html = fs.readFileSync(path.join(__dirname, "public", "city.html"), "utf8")
.replace("<title>Citywide Locksmith Service</title>", `<title>${title} | Citywide Roadside Lock & Key</title><meta name="description" content="${description}"><link rel="canonical" href="https://citywidelockandkey.com${req.path}">`)
.replace('id="pageTitle">Citywide Locksmith Service', `id="pageTitle">${title}`)
.replace('<p id="pageText"></p>', `<p id="pageText">${description}</p>`);
res.type("html").send(html);
});

app.listen(PORT, () => {
console.log(`Server running on port ${PORT}`);
});
