// Fake WebAudio: records every node created so tests can check that sounds actually schedule something.
class Param {
  constructor() { this.value = 0; this.calls = 0; }
  setValueAtTime(v) { this.value = v; this.calls++; return this; }
  linearRampToValueAtTime(v) { this.calls++; return this; }
  exponentialRampToValueAtTime(v) { this.calls++; return this; }
  setTargetAtTime(v) { this.value = v; this.calls++; return this; }
}
class Node { constructor(ctx) { this.ctx = ctx; this.connected = []; ctx.nodes++; } connect(n) { this.connected.push(n); return n; } }
export class FakeAudioContext {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.nodes = 0; this.started = 0; this.destination = new Node(this); }
  createGain() { const n = new Node(this); n.gain = new Param(); return n; }
  createOscillator() { const n = new Node(this); n.frequency = new Param(); n.detune = new Param(); n.start = () => { this.started++; }; n.stop = () => {}; return n; }
  createBiquadFilter() { const n = new Node(this); n.frequency = new Param(); n.Q = new Param(); return n; }
  createDynamicsCompressor() { return new Node(this); }
  createBufferSource() { const n = new Node(this); n.start = () => { this.started++; }; n.stop = () => {}; return n; }
  createBuffer(ch, len) { const data = new Float32Array(len); return { getChannelData: () => data }; }
  resume() { this.state = 'running'; }
}
