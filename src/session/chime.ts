/** Four soft notes made on the spot. Browsers allow it because waking the desktop takes a press. */
const NOTES = [392, 493.88, 587.33, 783.99];
const STEP = 0.16;
const LENGTH = 1.6;
const LOUDNESS = 0.05;

export function playChime(): void {
  try {
    const audio = new AudioContext();
    NOTES.forEach((frequency, i) => {
      const at = audio.currentTime + i * STEP;
      const tone = new OscillatorNode(audio, { type: 'triangle', frequency });
      const level = new GainNode(audio, { gain: 0 });
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(LOUDNESS, at + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, at + LENGTH);
      tone.connect(level).connect(audio.destination);
      tone.start(at);
      tone.stop(at + LENGTH);
    });
    setTimeout(() => void audio.close(), (NOTES.length * STEP + LENGTH) * 1000 + 200);
  } catch {
    // Sound is an extra; a browser without it still gets the desktop.
  }
}
