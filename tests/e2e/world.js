// Runs inside the page. Replaces the microphone with a virtual door: a real hiss, played by a second
// audio clock that runs slightly fast at a different sample rate, fading as an invisible hand moves.
(() => {
  const setup = window.__world;
  // Four seconds of each band. Together they are the hiss.
  const loops = setup.hiss.map((band) => {
    const out = new Float32Array(44100 * 4);
    for (const { hz, phase } of band) {
      const step = (2 * Math.PI * hz) / 44100;
      let before = Math.cos(phase - step);
      let now = Math.cos(phase);
      for (let i = 0; i < out.length; i++) {
        out[i] += 0.06 * now;
        [before, now] = [now, 2 * Math.cos(step) * now - before];
      }
    }
    return out;
  });
  /** One loudness for every band, whether told one number or twelve. */
  const each = (share) => loops.map((_, b) => Math.sqrt(Array.isArray(share) ? share[b] : share) * setup.far);
  let context;
  let hiss = [];
  let stream;

  const build = () => {
    context = new AudioContext({ sampleRate: 44100 });
    const out = context.createMediaStreamDestination();
    hiss = loops.map((loop) => {
      const buffer = context.createBuffer(1, loop.length, 44100);
      buffer.copyToChannel(loop, 0);
      const player = new AudioBufferSourceNode(context, { buffer, loop: true, playbackRate: 1.00006 });
      const volume = new GainNode(context, { gain: 0 });
      player.connect(volume).connect(out);
      player.start(0, 1.234);
      return volume;
    });

    const noise = context.createBuffer(1, 44100 * 3, 44100);
    const data = noise.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      low = 0.96 * low + 0.04 * white;
      data[i] = low * 3 + white * 0.3;
    }
    const room = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const roomVolume = new GainNode(context, { gain: setup.room });
    room.connect(roomVolume).connect(out);
    room.start();
    stream = out.stream;
    window.__door.hold(setup.solid);
  };

  window.__door = {
    /** Keep the phone still somewhere. Loudness is a share of the hiss at the far side of the door. */
    hold(share) {
      each(share).forEach((v, b) => {
        hiss[b].gain.cancelScheduledValues(0);
        hiss[b].gain.setTargetAtTime(v, context.currentTime, 0.03);
      });
    },
    /** Slide along an edge: one loudness for each step of the way. */
    slide(shares, seconds) {
      const now = context.currentTime;
      const curves = shares.map(each);
      hiss.forEach(({ gain }, b) => {
        gain.cancelScheduledValues(0);
        gain.setValueCurveAtTime(Float32Array.from(curves, (c) => c[b]), now + 0.02, seconds);
      });
    },
  };

  navigator.mediaDevices.getUserMedia = async () => {
    if (setup.refuse) throw new DOMException('Permission denied', 'NotAllowedError');
    build();
    await context.resume();
    return stream;
  };
})();
