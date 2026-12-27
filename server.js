// Starts I Knew That! The program is in the app folder: this file is only here so "node server.js" keeps working.
// If the node_modules folder (the parts the game is built from) is missing, the game can't start, so instead
// the audience display and host panel get a page that says so, rather than "This site can't be reached".
try {
  require.resolve('ws');
  require.resolve('qrcode');
} catch (e) {
  const port = +process.env.PORT || 3000;
  const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>I Knew That! can't start</title><meta http-equiv="refresh" content="20">
<style>body{font:3.2vh/1.5 sans-serif;background:#140205;color:#ecc98c;display:flex;align-items:center;justify-content:center;height:96vh;margin:0}
div{max-width:70vw}h1{color:#fff;font-size:5vh}b{color:#fff}</style></head><body><div><h1>I Knew That! can't start</h1>
<p>The <b>node_modules</b> folder is missing from the game folder (on the quiz stick: <b>buzz-quiz\\node_modules</b>).
It holds the parts the game is built from, including the buzzer driver.</p>
<p>On a Windows PC, run <b>start-windows.bat</b> with the internet connected: it puts them back.
On the quiz stick, copy the node_modules folder back into the stick's buzz-quiz folder.</p></div></body></html>`;
  console.error('  I Knew That! can\'t start: the node_modules folder is missing (run npm install, or put it back).');
  require('http').createServer((req, res) => { res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page); }).listen(port);
  return;
}
require('./app/server.js');
