// Apply the shared conversion configuration to existing large static landing pages.
const fs = require('node:fs');
const path = require('node:path');
const pages = ['index.html','city.html','commercial-mag-lock.html','baltimore-car-lockout.html','parkville/index.html','perry-hall/index.html','white-marsh/index.html','essex/index.html'];
for (const page of pages) {
  const file = path.join(__dirname, '..', 'public', page);
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, script => /gtag|citywide-tracking\.js/.test(script) ? '' : script);
  if (!html.includes('</head>')) throw new Error('Missing head: ' + page);
  html = html.replace('</head>', '<script async src="https://www.googletagmanager.com/gtag/js?id=AW-16693027016"></script><script src="/citywide-tracking.js?v=20261208" defer></script></head>');
  fs.writeFileSync(file, html);
}
console.log('Prepared Google Ads tracking on ' + pages.length + ' landing pages.');


 // Install first-party visitor detection on public customer pages, not admin/provider pages.
 function installVisitor(dir) {
   for(const item of fs.readdirSync(dir,{withFileTypes:true})){
     if (/^(admin|provider|dashboard|internal|node_modules)([.-]|$)/i.test(item.name)) continue;
     const file=path.join(dir,item.name);
     if(item.isDirectory()){installVisitor(file);continue;}
     if(!item.name.endsWith('.html'))continue;
     let html=fs.readFileSync(file,'utf8');
     if(!/<\/head>/i.test(html)||html.includes('/citywide-visitor.js'))continue;
     html=html.replace(/<\/head>/i,'<script src="/citywide-visitor.js?v=1" defer></script></head>');
     fs.writeFileSync(file,html);
   }
 }
 installVisitor(path.join(__dirname,'..','public'));
