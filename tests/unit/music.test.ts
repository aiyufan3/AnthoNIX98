import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { site } from '../../site.config.ts';
import * as player from '../../src/music/player.ts';
import { spokenTime, timeText } from '../../src/music/time.ts';
import { sentence, type Said } from '../../src/music/words.ts';

const { checkMusic, commandText, embedUrl, isPlayerMessage, PLAYER_ORIGIN, readPlayerMessage } =
  player;

const tracks = [
  { title: 'One', artist: 'A', youtube: 'AAAAAAAAAAA' },
  { title: 'Two', artist: 'B', youtube: 'BBBBBBBBBBB' },
  { title: 'Three', artist: 'C', youtube: 'CCCCCCCCCCC' },
];

test('the player is YouTube’s own, without cookies, and plays the rest of the tape after the song pressed', () => {
  const url = new URL(embedUrl(tracks, 1, 'https://you.example'));
  expect(url.origin).toBe(PLAYER_ORIGIN);
  expect(PLAYER_ORIGIN).toBe('https://www.youtube-nocookie.com');
  expect(url.pathname).toBe('/embed/BBBBBBBBBBB');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    autoplay: '1',
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
    controls: '0',
    fs: '0',
    origin: 'https://you.example',
    playlist: 'CCCCCCCCCCC,AAAAAAAAAAA',
  });
  expect(
    new URL(embedUrl(tracks.slice(0, 1), 0, 'https://you.example')).searchParams.has('playlist'),
  ).toBe(false);
  // There is no way out to YouTube any more.
  expect('watchUrl' in player).toBe(false);
});

test('only what the player says about a known song is believed', () => {
  const ids = tracks.map(({ youtube }) => youtube);
  const say = (event: string, info: unknown) =>
    readPlayerMessage(JSON.stringify({ event, info }), ids);
  expect(say('infoDelivery', { videoData: { video_id: 'CCCCCCCCCCC' }, playerState: 1 })).toEqual({
    ready: true,
    video: 'CCCCCCCCCCC',
    state: 1,
  });
  // A song that is not on the tape is never taken for one that is.
  expect(say('infoDelivery', { videoData: { video_id: 'ZZZZZZZZZZZ' } })).toEqual({
    ready: true,
    foreign: true,
  });
  expect(say('onStateChange', 2)).toEqual({ state: 2 });
  expect(say('onError', 150)).toEqual({ error: 150 });
  expect(say('onStateChange', 'playing')).toEqual({});
  for (const junk of ['', '{', 'null', '[]', 42, { event: 'onError', info: 1 }, '{"event":"x"}'])
    expect(readPlayerMessage(junk, ids)).toEqual({});
});

test('only a message in JSON counts as an answer of the player', () => {
  for (const message of ['{"event":"onReady"}', '{"event":"x"}', '{}'])
    expect(isPlayerMessage(message), message).toBe(true);
  for (const junk of ['not json', '', '{', 'null', '42', '"text"', '[]', 42, { event: 'onReady' }])
    expect(isPlayerMessage(junk), String(junk)).toBe(false);
});

test('the first words of the player and everything it reports are read', () => {
  const ids = tracks.map(({ youtube }) => youtube);
  const say = (event: string, info?: unknown) =>
    readPlayerMessage(JSON.stringify({ event, info }), ids);
  const full = {
    videoData: { video_id: 'AAAAAAAAAAA', title: 'Never read', author: 'Never read' },
    playerState: 1,
    currentTime: 83.5,
    duration: 291,
    volume: 80,
    muted: false,
    playlist: ids,
    videoUrl: 'https://elsewhere.example/',
  };
  const read = { ready: true, video: 'AAAAAAAAAAA', state: 1, time: 83.5, length: 291 };
  expect(say('initialDelivery', full)).toEqual({ ...read, volume: 80, muted: false });
  expect(say('infoDelivery', full)).toEqual({ ...read, volume: 80, muted: false });
  expect(say('onReady')).toEqual({ ready: true });
  expect(say('infoDelivery', { muted: true, volume: 0, currentTime: 0 })).toEqual({
    ready: true,
    muted: true,
    volume: 0,
    time: 0,
  });
  for (const state of [-1, 0, 1, 2, 3, 5]) expect(say('onStateChange', state)).toEqual({ state });
});

test('numbers out of range, of the wrong type or in the wrong place are refused', () => {
  const ids = tracks.map(({ youtube }) => youtube);
  const say = (info: unknown) =>
    readPlayerMessage(JSON.stringify({ event: 'infoDelivery', info }), ids);
  for (const info of [
    { currentTime: Number.NaN, duration: Number.POSITIVE_INFINITY, volume: Number.NaN },
    { currentTime: -1, duration: -5, volume: -1 },
    { currentTime: '83', duration: '291', volume: '80', playerState: '1', muted: 'true' },
    { duration: 0, volume: 101, playerState: 4, muted: 1 },
    { playerState: 7, currentTime: true, duration: false, volume: true, muted: null },
    { videoData: { video_id: 42 } },
    { videoData: 'AAAAAAAAAAA' },
  ])
    expect(say(info), JSON.stringify(info)).toEqual({ ready: true });
  for (const state of [4, 6, -2, 1.5, '1']) {
    expect(readPlayerMessage(JSON.stringify({ event: 'onStateChange', info: state }), ids)).toEqual(
      {},
    );
  }
  expect(readPlayerMessage(JSON.stringify({ event: 'onError', info: 'oops' }), ids)).toEqual({});
  expect(readPlayerMessage(JSON.stringify({ event: 'infoDelivery', info: 3 }), ids)).toEqual({});
});

test('a command keeps its numbers and true or false as they are', () => {
  expect(JSON.parse(commandText('seekTo', [113, true]))).toEqual({
    event: 'command',
    func: 'seekTo',
    args: [113, true],
    id: 'music',
    channel: 'widget',
  });
  expect(JSON.parse(commandText('playVideo', []))).toMatchObject({ func: 'playVideo', args: [] });
});

test('a tape with a wrong address or a song twice says what is wrong', () => {
  expect(() => checkMusic({ title: 'Tape', tracks })).not.toThrow();
  expect(() => checkMusic({ title: 'Tape', tracks: [] })).not.toThrow();
  const bad = (youtube: string) => ({
    title: 'Tape',
    tracks: [{ title: 'x', artist: 'y', youtube }],
  });
  for (const youtube of ['https://youtu.be/AAAAAAAAAAA', 'AAAA', 'AAAAAAAAAAA?x=1', '../AAAAAAAA'])
    expect(() => checkMusic(bad(youtube)), youtube).toThrow('11 letters');
  expect(() => checkMusic({ title: 'Tape', tracks: [...tracks, tracks[0]!] })).toThrow('twice');
  expect(() => checkMusic({ title: ' ', tracks })).toThrow('title');
});

test('the tape of this site is in order', () => {
  expect(() => checkMusic(site.music)).not.toThrow();
});

test('times are shown as a 1998 deck shows them, and read out in words', () => {
  expect(timeText(83)).toBe('01:23');
  expect(timeText(83.9)).toBe('01:23');
  expect(timeText(0)).toBe('00:00');
  expect(timeText(undefined)).toBe('--:--');
  expect(spokenTime(83)).toBe('1 minute 23 seconds');
  expect(spokenTime(60)).toBe('1 minute');
  expect(spokenTime(1)).toBe('1 second');
  expect(spokenTime(0)).toBe('0 seconds');
  expect(spokenTime(291.7)).toBe('4 minutes 51 seconds');
});

test('the window never names where the songs come from, and has a sentence for every error', () => {
  expect(readFileSync('src/music/words.ts', 'utf8')).not.toMatch(/youtube/i);
  const songs = [{ title: 'Xtal', artist: 'Aphex Twin' }];
  const all: Said[] = [
    { kind: 'ready' },
    { kind: 'empty' },
    { kind: 'loading', index: 0 },
    { kind: 'playing', index: 0 },
    { kind: 'paused' },
    { kind: 'stopped' },
    { kind: 'ended' },
    { kind: 'not-started' },
    { kind: 'no-answer' },
    { kind: 'sound-off' },
    { kind: 'foreign' },
    ...[2, 5, 100, 101, 150, 999].map((code) => ({ kind: 'refused' as const, index: 0, code })),
  ];
  for (const said of all) {
    const text = sentence(said, songs);
    expect(text, said.kind).toMatch(/\S/);
    expect(text, said.kind).not.toMatch(/youtube|mp3|kbps|khz|stereo/i);
  }
  const refused = (code: number) => sentence({ kind: 'refused', index: 0, code }, songs);
  expect(refused(100)).toBe('“Xtal” cannot be played here: it is no longer available.');
  expect(refused(101)).toBe(
    '“Xtal” cannot be played here: its owner does not allow it on other sites.',
  );
  expect(refused(150)).toBe(refused(101));
  for (const code of [2, 5, 999]) expect(refused(code)).toBe('“Xtal” cannot be played here.');
  expect(sentence({ kind: 'playing', index: 0 }, songs)).toBe('Playing: Xtal, Aphex Twin');
  expect(sentence({ kind: 'loading', index: 0 }, songs)).toBe('Loading Xtal…');
  expect(sentence({ kind: 'not-started' }, songs)).toBe('Not started yet. Press Play again.');
  expect(sentence({ kind: 'no-answer' }, songs)).toBe('No answer from the player.');
  // Mute is a check box, as in the volume control of 1998.
  expect(sentence({ kind: 'sound-off' }, songs)).toBe(
    'The sound is off. Uncheck Mute to turn it on.',
  );
});
