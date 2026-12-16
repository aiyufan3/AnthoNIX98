/**
 * Stands in for YouTube's player in the browser tests, which never reach YouTube. It answers through postMessage as
 * the real one is believed to, keeps every command it gets in `window.received` and counts the calls to listen in
 * `window.calls`. A test calls its hooks to make it report: tick, end, moveOn, fail, skip, leave, quiet and report.
 */
export interface StandInOptions {
  /** Waits, ready, until it is told to play, as a player that cannot start by itself. */
  readonly hold?: boolean;
  /** Never answers at all. */
  readonly silent?: boolean;
  /** Starts with the sound off. */
  readonly muted?: boolean;
  /** Seconds in each song, by video id. Any other song is 200 seconds long. */
  readonly durations?: Readonly<Record<string, number>>;
  /** The volume it reports after it was asked for n. */
  readonly answer?: (n: number) => number;
  /** Reports a seek or a volume this many milliseconds late, as a slow player would. */
  readonly slow?: number;
  /** Is not listening yet for its first few calls, so it answers only a later one. */
  readonly deaf?: number;
  /** Forgets every request for reports made before it answered, as a player that was not ready for them. */
  readonly forgets?: boolean;
  /** Sends a message that is not JSON as soon as it loads. */
  readonly junk?: boolean;
}

/** What a test reads back from the stand-in: each command, with the type of each argument. */
export interface Received {
  readonly func: string;
  readonly args: readonly unknown[];
  readonly types: readonly string[];
}

export function standIn(options: StandInOptions = {}): string {
  const { hold = false, silent = false, muted = false, durations = {} } = options;
  const { slow = 0, deaf = 0, forgets = false, junk = false } = options;
  const settings = JSON.stringify({ hold, silent, muted, durations, slow, deaf, forgets, junk });
  const answer = (options.answer ?? ((n: number) => n)).toString();
  return `<!doctype html><body style="margin:0;background:#000;color:#fff">stand-in player
<button type="button">a key inside the player</button><script>
const options = ${settings};
const answer = ${answer};
const id = location.pathname.split('/').pop();
const asked = new Set();
window.received = [];
window.calls = 0;
let state = options.hold ? 5 : 1;
let volume = 80;
let muted = options.muted;
let begun = false;
let quiet = false;
const post = (message) => parent.postMessage(JSON.stringify(message), '*');
const info = (data) => post({ event: 'infoDelivery', info: data });
const length = (video) => options.durations[video] ?? 200;
// Like the real player, it sends changes and errors only to a page that asked for them.
const tell = (event, value) => asked.has(event) && post({ event, info: value });
const later = (report) => (options.slow ? setTimeout(report, options.slow) : report());
if (options.junk) parent.postMessage('not json', '*');
const become = (next) => {
  state = next;
  info({ playerState: next });
  tell('onStateChange', next);
};
addEventListener('message', (event) => {
  let data;
  try { data = JSON.parse(event.data); } catch { return; }
  if (data.event === 'listening') {
    window.calls += 1;
    if (begun || options.silent || window.calls <= options.deaf) return;
    begun = true;
    const first = { videoData: { video_id: id }, playerState: state, currentTime: 0, duration: length(id), volume, muted };
    post({ event: 'initialDelivery', info: first });
    post({ event: 'onReady' });
    return;
  }
  if (data.event !== 'command') return;
  const args = data.args ?? [];
  window.received.push({ func: data.func, args, types: args.map((arg) => typeof arg) });
  if (data.func === 'addEventListener') return (begun || !options.forgets) && asked.add(args[0]);
  if (options.silent || quiet) return;
  if (data.func === 'playVideo') become(1);
  if (data.func === 'pauseVideo') become(2);
  if (data.func === 'seekTo' && typeof args[0] === 'number') later(() => info({ currentTime: args[0] }));
  if (data.func === 'setVolume' && typeof args[0] === 'number') later(() => info({ volume: (volume = answer(args[0])) }));
  if (data.func === 'mute') info({ muted: (muted = true) });
  if (data.func === 'unMute') info({ muted: (muted = false) });
});
window.tick = (time, duration) => info({ currentTime: time, ...(duration === undefined ? {} : { duration }) });
window.end = () => become(0);
window.moveOn = (video) => {
  info({ videoData: { video_id: video }, playerState: 1, currentTime: 0, duration: length(video) });
  tell('onStateChange', 1);
};
window.fail = (code = 150) => tell('onError', code);
// After an error the player loads the next song on the tape, which may not play either.
window.skip = (video) => info({ videoData: { video_id: video }, playerState: -1 });
window.leave = () => (location.href = 'https://elsewhere.example/');
window.quiet = () => (quiet = true);
window.report = (data) => info(data);
</script>`;
}

/** A report that would change the list, the time, the volume and the sound, were it believed. */
export const lies = (video: string) => ({
  videoData: { video_id: video },
  playerState: 1,
  currentTime: 50,
  volume: 10,
  muted: true,
});

/** A page at another address, in the window's own frame, that claims to be the player. */
export const elsewhere = (video: string) =>
  `<!doctype html><script>parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: ${JSON.stringify(lies(video))} }), '*');</script>`;
