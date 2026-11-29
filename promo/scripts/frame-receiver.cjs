// Local receiver for the screencast frames of the real app recording (promo/scripts/record-demo.js).
// Playwright MCP's code sandbox cannot write files, so it posts each frame here and this writes it to disk.
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'recording', 'frames');
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
const index = [];

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (url.pathname === '/frame') {
      const n = Number(url.searchParams.get('n'));
      const name = `f${String(n).padStart(6, '0')}.jpg`;
      fs.writeFileSync(path.join(DIR, name), Buffer.from(body, 'base64'));
      index.push({ n, t: Number(url.searchParams.get('t')), name });
    } else if (url.pathname === '/done') {
      index.sort((a, b) => a.n - b.n);
      fs.writeFileSync(path.join(DIR, '..', 'frames.json'), JSON.stringify(index));
      fs.writeFileSync(path.join(DIR, '..', 'marks.json'), body);
      console.log(`done: ${index.length} frames`);
    }
    res.end('ok');
  });
}).listen(4599, '127.0.0.1', () => console.log('receiver on 4599'));
