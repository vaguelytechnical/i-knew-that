// Reads PS2/PS3 Buzz! dongles (wired or wireless) over USB HID and drives the red buzzer lights.
// Each dongle = 4 handsets. Input report: buttons are 20 contiguous bits starting at byte 2,
// 5 bits per handset in the order red, yellow, green, orange, blue.
// LED output report: [reportId 0x00, 0x00, led1, led2, led3, led4, 0x00, 0x00] (0xFF = on).

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const BUTTON_ORDER = ['red', 'yellow', 'green', 'orange', 'blue'];
const SONY_VID = 0x054c;
const BUZZ_PIDS = [0x0002, 0x1000];

let HID = null;
try { HID = require('node-hid'); } catch (e) { HID = null; }

// Which USB socket a dongle is in, so it's recognised if it's plugged back in. Linux renumbers /dev/hidraw0, 1, 2... each
// time, so look up the socket ("1-3"); elsewhere the path itself stays the same.
function socketOf(devPath) {
  try {
    const m = /\/((?:\d+-[\d.]+)):[\d.]+\//.exec(fs.realpathSync(`/sys/class/hidraw/${path.basename(devPath)}/device`) + '/');
    if (m) return m[1];
  } catch (e) {}
  return devPath;
}

// Every set of buzzers (a dongle) has a number, 0 to 4, and keeps it for as long as the game runs: unplugging one set
// never changes the others' numbers. A set that's plugged back in gets its old number, so its players carry on.
class Buzzers extends EventEmitter {
  constructor() {
    super();
    this.dongles = [];                     // { n, path, device, prev: [], leds: [4 bools] }, in order of n
    this.sockets = {};                     // set number -> the USB socket it was last in
    this.lost = [];                        // numbers of the sets that have been unplugged, most recent last
    this.available = !!HID;
    // BUZZ_FAKE=1 to 5 pretends that many dongles are plugged in, for trying things without real buzzers.
    // The audience display's keyboard keys (1-4, QWER, ASDF, ZXCV, GHJK) then press the first four pretend handsets.
    this.fake = Math.max(0, Math.min(5, parseInt(process.env.BUZZ_FAKE, 10) || 0));
    for (let i = 0; i < this.fake; i++) this.dongles.push({ n: i, path: `fake${i}`, device: { write() {}, close() {} }, prev: [], leds: [false, false, false, false] });
    if (this.fake) this.available = true;
    if (this.available) {
      this.scan();
      this.scanTimer = setInterval(() => this.scan(), 3000);
    }
  }

  get handsetCount() { return this.dongles.length * 4; }
  // every handset's id, in order: dongle 1 handsets 1-4, then dongle 2...
  get handsetIds() { const ids = []; this.dongles.forEach(d => { for (let h = 0; h < 4; h++) ids.push(`hid${d.n}-${h}`); }); return ids; }

  // The number for a set that has just been plugged in: its old one if the socket is known, or else the last set to be
  // unplugged (it's probably that one, in another socket), or else the first number nobody has
  numberFor(socket) {
    const inUse = new Set(this.dongles.map(d => d.n));
    const known = Object.keys(this.sockets).map(Number).find(n => this.sockets[n] === socket && !inUse.has(n));
    if (known !== undefined) return known;
    const lost = this.lost.filter(n => !inUse.has(n));
    if (lost.length) return lost[lost.length - 1];
    let n = 0; while (inUse.has(n)) n++;
    return n;
  }
  add(dongle, socket) {
    dongle.n = this.numberFor(socket);
    this.sockets[dongle.n] = socket;
    this.lost = this.lost.filter(n => n !== dongle.n);
    this.dongles.push(dongle); this.dongles.sort((a, b) => a.n - b.n);
  }

  scan() {
    if (!HID) return;
    let list = [];
    try { list = HID.devices(); } catch (e) { return; }
    const found = list.filter(d =>
      (d.vendorId === SONY_VID && BUZZ_PIDS.includes(d.productId)) ||
      (d.product && /buzz/i.test(d.product)));
    // one entry per physical device path
    const seen = new Set();
    for (const d of found) {
      if (!d.path || seen.has(d.path)) continue;
      seen.add(d.path);
      if (this.dongles.some(x => x.path === d.path)) continue;
      this.open(d.path);
    }
  }

  open(path) {
    let device;
    try { device = new HID.HID(path); } catch (e) { return; }
    const dongle = { path, device, prev: new Array(20).fill(false), leds: [false, false, false, false] };
    this.add(dongle, socketOf(path));
    device.on('data', data => {
      if (!this.dongles.includes(dongle) || data.length < 5) return;
      const bits = data[2] | (data[3] << 8) | (data[4] << 16);
      for (let i = 0; i < 20; i++) {
        const on = !!(bits & (1 << i));
        if (on && !dongle.prev[i]) {
          const handset = Math.floor(i / 5);
          this.emit('press', { id: `hid${dongle.n}-${handset}`, button: BUTTON_ORDER[i % 5] });
        }
        dongle.prev[i] = on;
      }
    });
    device.on('error', () => this.close(dongle));
    this.writeLeds(dongle);
    this.emit('plugged', dongle.n);
    this.emit('change', this.handsetCount);
  }

  close(dongle) {
    if (!this.dongles.includes(dongle)) return;
    try { dongle.device.close(); } catch (e) {}
    this.dongles = this.dongles.filter(d => d !== dongle);
    this.lost = this.lost.filter(n => n !== dongle.n).concat(dongle.n);
    this.emit('unplugged', dongle.n);
    this.emit('change', this.handsetCount);
  }

  // Testing with pretend buzzers: unplug set n, or plug it back in
  fakePlug(n, on) {
    if (!this.fake) return;
    const d = this.dongles.find(x => x.n === n);
    if (!on && d) return this.close(d);
    if (!on || d) return;
    const dongle = { path: `fake${n}`, device: { write() {}, close() {} }, prev: [], leds: [false, false, false, false] };
    this.sockets[n] = this.sockets[n] || `fake${n}`;
    this.add(dongle, this.sockets[n]);
    this.emit('plugged', dongle.n);
    this.emit('change', this.handsetCount);
  }

  // ids: set of handset ids (e.g. "hid0-2") that should be lit
  setLit(ids) {
    for (const dongle of this.dongles) {
      const leds = [0, 1, 2, 3].map(h => ids.has(`hid${dongle.n}-${h}`));
      if (leds.every((v, i) => v === dongle.leds[i])) continue;
      dongle.leds = leds;
      this.writeLeds(dongle);
    }
  }

  writeLeds(dongle) {
    const l = dongle.leds.map(v => (v ? 0xff : 0x00));
    try { dongle.device.write([0x00, 0x00, ...l, 0x00, 0x00]); }
    catch (e) { try { dongle.device.write([0x00, 0x00, ...l]); } catch (e2) {} }
  }

  shutdown() {
    clearInterval(this.scanTimer);
    for (const d of this.dongles) { d.leds = [false, false, false, false]; this.writeLeds(d); try { d.device.close(); } catch (e) {} }
  }
}

module.exports = { Buzzers };
