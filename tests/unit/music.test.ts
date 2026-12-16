import { expect, test } from 'vitest';
import { site } from '../../site.config.ts';
import {
  checkMusic,
  embedUrl,
  PLAYER_ORIGIN,
  readPlayerMessage,
  watchUrl,
} from '../../src/music/player.ts';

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
    origin: 'https://you.example',
    playlist: 'CCCCCCCCCCC,AAAAAAAAAAA',
  });
  expect(
    new URL(embedUrl(tracks.slice(0, 1), 0, 'https://you.example')).searchParams.has('playlist'),
  ).toBe(false);
  expect(watchUrl('BBBBBBBBBBB')).toBe('https://www.youtube.com/watch?v=BBBBBBBBBBB');
});

test('only what the player says about a known song is believed', () => {
  const ids = tracks.map(({ youtube }) => youtube);
  const say = (event: string, info: unknown) =>
    readPlayerMessage(JSON.stringify({ event, info }), ids);
  expect(say('infoDelivery', { videoData: { video_id: 'CCCCCCCCCCC' }, playerState: 1 })).toEqual({
    video: 'CCCCCCCCCCC',
    state: 1,
  });
  expect(say('infoDelivery', { videoData: { video_id: 'ZZZZZZZZZZZ' } })).toEqual({});
  expect(say('onStateChange', 2)).toEqual({ state: 2 });
  expect(say('onError', 150)).toEqual({ error: 150 });
  expect(say('onStateChange', 'playing')).toEqual({});
  for (const junk of ['', '{', 'null', '[]', 42, { event: 'onError', info: 1 }, '{"event":"x"}'])
    expect(readPlayerMessage(junk, ids)).toEqual({});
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
