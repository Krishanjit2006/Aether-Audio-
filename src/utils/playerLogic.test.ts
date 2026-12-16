import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COVER_AWAKENING,
  COVER_CASCADING,
  COVER_ENDLESS_SKY,
} from '../data/defaultTracks.ts';
import {
  deriveFallbackAlbumColors,
  extractDominantColorsFromPixels,
  extractSvgCoverColors,
} from './albumTheme.ts';
import {
  buildLocalWordSuggestions,
  mergeOnlineSuggestions,
  shouldFetchOnlineSuggestions,
} from './onlineSuggestions.ts';
import {
  buildOnlineTrackSharePayload,
  getCanonicalShareUrl,
} from './onlineShare';
import {
  detectPwaPlatform,
  isStandaloneDisplayMode,
  resolveInstallAction,
} from './pwaHelpers';
import {
  getAndroidMiniPlayerState,
  getAndroidTopBarTitle,
  shouldShowAndroidMiniPlayer,
  shouldUseAndroidAppLayout,
} from './androidLayout';
import { normalizeDeviceVolume } from './androidVolumeBridge';
import {
  filterOfflinePlayableTracks,
  isOfflinePlayableTrack,
  resolveOfflineCurrentTrackId,
} from './offlinePlayback';
import {
  DEFAULT_THEME_MODE,
  getAmbientNavPillColor,
  getLogoThemeTokens,
  normalizeThemeMode,
  resolveThemeMode,
  toggleThemeMode,
} from './themeMode';
import {
  DEFAULT_VOLUME,
  SEEK_STEP_SECONDS,
  applyBeatEmphasis,
  calculateProgressPercent,
  computeBeatAuraMetrics,
  computeEdgeSpectrumLevels,
  computeSeekOffsetTime,
  cycleRepeatMode,
  cycleRgbPalette,
  filterTracks,
  formatTime,
  getNextTrackIndex,
  getRgbBarColor,
  mapLogFrequencyBins,
  getPrevTrackAction,
  groupTracksByAlbum,
  groupTracksByArtist,
  isEdgeSpectrumActive,
  isSupportedAudioFilename,
  parseFilenameMetadata,
  parseSideMonitorSetting,
  reorderTracks,
  shouldClearFiltersForLocate,
  sortTracks,
  stepVolume,
  synthesizeBeatSpectrum,
} from './playerLogic';
import { Track } from '../types/player';
import {
  interleaveResults,
  mapArchiveTrack,
  mapAudiusTrack,
  mapHearThisTrack,
  mapItunesTrack,
  parseDurationValue,
  sanitizeCoverUrl,
  validateOnlineAudioUrl,
} from './onlineMusic';
import {
  isValidSpotifyTrackUri,
  spotifyDtoToOnlineResult,
  spotifyDtoToTrack,
} from './spotifyHelpers';
import {
  extractYouTubePlaylistId,
  extractYouTubeVideoId,
  formatYouTubePlaylistCount,
  isValidYouTubeVideoId,
  youtubeDtoToOnlineResult,
  youtubeDtoToTrack,
} from './youtubeHelpers';
import {
  addTracksToSavedPlaylist,
  createSavedPlaylistRecord,
  deleteSavedPlaylist,
  getPlaylistCollageCovers,
  inferPlaylistSource,
  isOnlineTrackDurable,
  mergeRememberedOnlineTracks,
  removeRememberedOnlineTrack,
  removeTrackFromSavedPlaylist,
  renameSavedPlaylist,
  reorderTracksInSavedPlaylist,
  sanitizePlaybackPosition,
  sanitizeTracksForStorage,
  updateSavedPlaylistMeta,
  upsertSavedPlaylist,
} from './playlistStorage';
import {
  applyTrackMetaOverride,
  removeTrackMetaOverride,
  sanitizeImageUrlInput,
  upsertTrackMetaOverride,
} from './trackMetadata';
import {
  addDeletedScannedKeys,
  buildLocalFileKey,
  filterOutDeletedScannedFiles,
  removeDeletedScannedKeys,
} from './folderStorage';
import {
  buildMediaMetadataInit,
  computeMediaPositionState,
  createSilentWavDataUrl,
} from '../audio/mediaSession';
import {
  canRetryBackgroundResume,
  isMobileAutoplayStalled,
  shouldAutoResumeBackgroundYouTube,
} from '../audio/ytPlayer';
import {
  MAX_BG_RESUME_ATTEMPTS,
  formatPocketClock,
  getBackgroundResumeDelayMs,
  parseBackgroundPlaySetting,
  shouldAutoResumeBackgroundYouTubeAudio,
  shouldRunExternalKeepalive,
} from './backgroundPlay';

const sampleTracks: Track[] = [
  {
    id: '1',
    title: 'Awakening',
    artist: 'Horizon Blue',
    collection: 'Dreamscape',
    duration: 245,
    cover: '',
    liked: false,
  },
  {
    id: '2',
    title: 'Cascading Light',
    artist: 'Aero Drift',
    collection: 'Solaris',
    duration: 180,
    cover: '',
    liked: true,
  },
  {
    id: '3',
    title: 'Endless Sky',
    artist: 'Horizon Blue',
    collection: 'Dreamscape',
    duration: 306,
    cover: '',
    liked: true,
  },
];

test('formatTime formats seconds cleanly with leading zeroes', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(25), '00:25');
  assert.equal(formatTime(306), '05:06');
  assert.equal(formatTime(-5), '00:00');
  assert.equal(formatTime(Number.NaN), '00:00');
});

test('calculateProgressPercent clamps and calculates percentage', () => {
  assert.equal(calculateProgressPercent(153, 306), 50);
  assert.equal(calculateProgressPercent(-10, 100), 0);
  assert.equal(calculateProgressPercent(200, 100), 100);
  assert.equal(calculateProgressPercent(10, 0), 0);
});

test('cycleRepeatMode transitions off -> all -> one -> off', () => {
  assert.equal(cycleRepeatMode('off'), 'all');
  assert.equal(cycleRepeatMode('all'), 'one');
  assert.equal(cycleRepeatMode('one'), 'off');
});

test('getNextTrackIndex handles sequential, repeat one, and shuffle', () => {
  assert.equal(getNextTrackIndex(2, 3, false, 'off', false), 0);
  assert.equal(getNextTrackIndex(1, 3, false, 'one', true), 1);
  assert.equal(getNextTrackIndex(1, 3, false, 'one', false), 2);
  // Shuffle avoids repeating currentIndex when multiple tracks exist
  assert.equal(getNextTrackIndex(0, 3, true, 'off', false, () => 0), 1);
  assert.equal(getNextTrackIndex(0, 0, false, 'off'), -1);
});

test('getPrevTrackAction restarts track when > 3s elapsed, otherwise goes to previous', () => {
  assert.deepEqual(getPrevTrackAction(1, 3, 10), { action: 'restart', index: 1 });
  assert.deepEqual(getPrevTrackAction(0, 3, 2), { action: 'previous', index: 2 });
  assert.deepEqual(getPrevTrackAction(2, 3, 0), { action: 'previous', index: 1 });
});

test('stepVolume clamps between 0 and 1 cleanly', () => {
  assert.equal(stepVolume(0.75, 0.1), 0.85);
  assert.equal(stepVolume(0.95, 0.1), 1);
  assert.equal(stepVolume(0.05, -0.1), 0);
});

test('computeSeekOffsetTime jumps by 10 seconds and clamps safely to track bounds', () => {
  assert.equal(SEEK_STEP_SECONDS, 10);
  assert.equal(computeSeekOffsetTime(25, 10, 180), 35);
  assert.equal(computeSeekOffsetTime(25, -10, 180), 15);
  assert.equal(computeSeekOffsetTime(4, -10, 180), 0);
  assert.equal(computeSeekOffsetTime(175, 10, 180), 180);
  assert.equal(computeSeekOffsetTime(30, 10, 0), 40);
  assert.equal(computeSeekOffsetTime(Number.NaN, -10, 120), 0);
});

test('filterTracks filters by query and favorites', () => {
  assert.equal(filterTracks(sampleTracks, 'horizon', false).length, 2);
  assert.equal(filterTracks(sampleTracks, '', true).length, 2);
  assert.equal(filterTracks(sampleTracks, 'solaris', true).length, 1);
  assert.equal(filterTracks(sampleTracks, 'nonexistent', false).length, 0);
});

test('sortTracks sorts by title, duration, and favorites', () => {
  assert.deepEqual(
    sortTracks(sampleTracks, 'duration').map((t) => t.id),
    ['2', '1', '3']
  );
  assert.deepEqual(
    sortTracks(sampleTracks, 'favorites').map((t) => t.liked),
    [true, true, false]
  );
});

test('reorderTracks moves songs up and down and clamps out-of-range indices', () => {
  const startIds = sampleTracks.map((t) => t.id);
  const movedDown = reorderTracks(sampleTracks, startIds[0], 2).map((t) => t.id);
  assert.deepEqual(movedDown, [startIds[1], startIds[2], startIds[0]]);

  const movedUp = reorderTracks(sampleTracks, startIds[2], 0).map((t) => t.id);
  assert.deepEqual(movedUp, [startIds[2], startIds[0], startIds[1]]);

  const clamped = reorderTracks(sampleTracks, startIds[0], 99).map((t) => t.id);
  assert.deepEqual(clamped, [startIds[1], startIds[2], startIds[0]]);

  assert.equal(reorderTracks(sampleTracks, 'missing', 1), sampleTracks);
  assert.equal(reorderTracks(sampleTracks, startIds[1], 1), sampleTracks);

  const pl = {
    id: 'pl-1',
    name: 'Custom',
    tracks: [...sampleTracks],
    createdAt: 1,
    updatedAt: 1,
    source: 'mixed' as const,
  };
  const updated = reorderTracksInSavedPlaylist([pl], 'pl-1', startIds[2], 0, 999);
  assert.deepEqual(
    updated[0].tracks.map((t) => t.id),
    [startIds[2], startIds[0], startIds[1]]
  );
  assert.equal(updated[0].updatedAt, 999);
});

test('groupTracksByArtist and groupTracksByAlbum aggregate accurately', () => {
  const artists = groupTracksByArtist(sampleTracks);
  assert.equal(artists.length, 2);
  assert.equal(artists[0].artist, 'Horizon Blue');
  assert.equal(artists[0].tracks.length, 2);

  const albums = groupTracksByAlbum(sampleTracks);
  assert.equal(albums.length, 2);
  assert.equal(albums[0].collection, 'Dreamscape');
  assert.equal(albums[0].totalDuration, 551);
});

test('parseFilenameMetadata extracts Artist - Title when formatted', () => {
  assert.deepEqual(parseFilenameMetadata('Tycho - Awake.mp3'), {
    artist: 'Tycho',
    title: 'Awake',
  });
  assert.deepEqual(parseFilenameMetadata('midnight_echoes.flac'), {
    artist: 'Your Music',
    title: 'midnight echoes',
  });
});

test('isSupportedAudioFilename recognizes audio extensions and mime types', () => {
  assert.equal(isSupportedAudioFilename('song.mp3'), true);
  assert.equal(isSupportedAudioFilename('track.FLAC'), true);
  assert.equal(isSupportedAudioFilename('notes.txt'), false);
  assert.equal(isSupportedAudioFilename('blob', 'audio/mpeg'), true);
});

test('cycleRgbPalette rotates through available RGB palettes', () => {
  assert.equal(cycleRgbPalette('sunset'), 'deep-ocean');
  assert.equal(cycleRgbPalette('deep-ocean'), 'neon-pulse');
  assert.equal(cycleRgbPalette('neon-pulse'), 'aurora');
  assert.equal(cycleRgbPalette('aurora'), 'ember-gold');
  assert.equal(cycleRgbPalette('ember-gold'), 'off');
  assert.equal(cycleRgbPalette('off'), 'sunset');
});

test('computeBeatAuraMetrics returns resting values when paused and scales with spectrum when playing', () => {
  const paused = computeBeatAuraMetrics([0.9, 0.8, 0.7, 0.6], false);
  assert.equal(paused.beatScale, 1);
  assert.equal(paused.beatOpacity, 0.45);

  const active = computeBeatAuraMetrics([1, 1, 0.5, 0.5, 0.25, 0.25], true);
  assert.ok(active.bassIntensity > active.trebleIntensity);
  assert.ok(active.beatScale > 1.2);
  assert.ok(active.beatOpacity > 0.8);
});

test('validateOnlineAudioUrl accepts http/https URLs and rejects unsafe schemes', () => {
  assert.equal(validateOnlineAudioUrl('https://cdn.example.com/song.mp3').ok, true);
  assert.equal(validateOnlineAudioUrl('http://stream.example.com/live').ok, true);
  assert.equal(validateOnlineAudioUrl('javascript:alert(1)').ok, false);
  assert.equal(validateOnlineAudioUrl('data:audio/mp3;base64,abc').ok, false);
  assert.equal(validateOnlineAudioUrl('not-a-url').ok, false);
  assert.equal(validateOnlineAudioUrl('').ok, false);
});

test('sanitizeCoverUrl allows safe image URLs and strips unsafe schemes', () => {
  assert.equal(sanitizeCoverUrl('https://img.example.com/cover.jpg'), 'https://img.example.com/cover.jpg');
  assert.equal(sanitizeCoverUrl('data:image/svg+xml;utf8,%3Csvg/%3E'), 'data:image/svg+xml;utf8,%3Csvg/%3E');
  assert.equal(sanitizeCoverUrl('javascript:alert(1)'), '');
});

test('parseDurationValue handles numeric seconds and mm:ss strings', () => {
  assert.equal(parseDurationValue(215.4), 215);
  assert.equal(parseDurationValue('04:12'), 252);
  assert.equal(parseDurationValue('1:02:05'), 3725);
  assert.equal(parseDurationValue('invalid'), 0);
});

test('mapAudiusTrack maps streamable Audius tracks and skips non-streamable ones', () => {
  assert.equal(mapAudiusTrack({ id: '1', title: 'Locked', is_streamable: false }), null);
  const mapped = mapAudiusTrack({
    id: 'abc123',
    title: 'Midnight Horizon',
    is_streamable: true,
    duration: 184,
    user: { name: 'Kaito' },
    artwork: { '480x480': 'https://cdn.example.com/art.jpg' },
  });
  assert.ok(mapped);
  assert.equal(mapped.title, 'Midnight Horizon');
  assert.equal(mapped.artist, 'Kaito');
  assert.equal(mapped.duration, 184);
  assert.equal(mapped.provider, 'audius');
  assert.equal(mapped.badgeLabel, 'Audius Full');
  assert.ok(mapped.streamUrl.includes('abc123/stream'));
});

test('mapHearThisTrack maps valid HearThis tracks and validates stream URL', () => {
  assert.equal(mapHearThisTrack({ title: 'No Stream', stream_url: 'javascript:alert(1)' }), null);
  const mapped = mapHearThisTrack({
    id: '9981',
    title: 'Sunset Session',
    duration: '312',
    genre: 'Deep House',
    stream_url: 'https://hearthis.app/dj/sunset/listen/?s=abc',
    artwork_url: 'https://img.hearthis.at/cover.jpg',
    user: { username: 'DJ Horizon' },
  });
  assert.ok(mapped);
  assert.equal(mapped.provider, 'hearthis');
  assert.equal(mapped.badgeLabel, 'HearThis Full');
  assert.equal(mapped.duration, 312);
  assert.equal(mapped.artist, 'DJ Horizon');
});

test('mapArchiveTrack maps Internet Archive MP3 metadata safely', () => {
  assert.equal(mapArchiveTrack({ identifier: '../bad' }, { name: 'track.mp3' }), null);
  const mapped = mapArchiveTrack(
    { identifier: 'NS050', title: 'Another Day', creator: 'No-Source' },
    { name: '01-intro_track.mp3', title: 'Intro Track', length: '03:45' }
  );
  assert.ok(mapped);
  assert.equal(mapped.provider, 'archive');
  assert.equal(mapped.badgeLabel, 'Archive Full');
  assert.equal(mapped.duration, 225);
  assert.equal(mapped.streamUrl, 'https://archive.org/download/NS050/01-intro_track.mp3');
});

test('interleaveResults balances tracks across free platforms without duplicates', () => {
  const mk = (id: string, url: string) => ({
    id,
    title: id,
    artist: 'A',
    album: 'B',
    duration: 120,
    streamUrl: url,
    cover: '',
    provider: 'audius' as const,
    badgeLabel: 'Audius Full',
  });
  const out = interleaveResults([
    [mk('a1', 'https://a.com/1.mp3'), mk('a2', 'https://a.com/2.mp3')],
    [mk('h1', 'https://h.com/1.mp3'), mk('dup', 'https://a.com/1.mp3')],
  ]);
  assert.deepEqual(
    out.map((x) => x.id),
    ['a1', 'h1', 'a2']
  );
});

test('mapItunesTrack maps valid catalog previews and upgrades artwork size', () => {
  assert.equal(mapItunesTrack({ trackName: 'Missing URL' }), null);
  const mapped = mapItunesTrack({
    trackId: 99,
    trackName: 'One More Time',
    artistName: 'Daft Punk',
    collectionName: 'Discovery',
    previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a',
    artworkUrl100: 'https://is1-ssl.mzstatic.com/image/100x100bb.jpg',
  });
  assert.ok(mapped);
  assert.equal(mapped.title, 'One More Time');
  assert.equal(mapped.duration, 30);
  assert.equal(mapped.cover, 'https://is1-ssl.mzstatic.com/image/480x480bb.jpg');
  assert.equal(mapped.provider, 'itunes');
});

test('isValidSpotifyTrackUri validates Spotify track URI format', () => {
  assert.equal(isValidSpotifyTrackUri('spotify:track:3n3Ppam7vgaVa1iaRUc9Lp'), true);
  assert.equal(isValidSpotifyTrackUri('spotify:album:12345'), false);
  assert.equal(isValidSpotifyTrackUri('javascript:alert(1)'), false);
});

test('spotifyDtoToOnlineResult and spotifyDtoToTrack map full-length Spotify tracks cleanly', () => {
  const dto = {
    id: 'spotify-3n3Ppam7vgaVa1iaRUc9Lp',
    uri: 'spotify:track:3n3Ppam7vgaVa1iaRUc9Lp',
    title: 'Mr. Brightside',
    artist: 'The Killers',
    album: 'Hot Fuss',
    duration: 222,
    cover: 'https://i.scdn.co/image/ab67616d0000b273',
  };
  const result = spotifyDtoToOnlineResult(dto);
  assert.equal(result.provider, 'spotify');
  assert.equal(result.badgeLabel, 'Spotify Full');
  assert.equal(result.spotifyUri, dto.uri);

  const track = spotifyDtoToTrack(dto);
  assert.equal(track.spotifyUri, dto.uri);
  assert.equal(track.sampleRate, 'Spotify');
  assert.equal(track.duration, 222);
});

test('extractYouTubeVideoId parses standard, short, music, shorts, embed URLs and bare IDs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=AUQQQ-_4oNs'), 'AUQQQ-_4oNs');
  assert.equal(extractYouTubeVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/5qap5aO4i9A?si=xyz'), '5qap5aO4i9A');
  assert.equal(extractYouTubeVideoId('https://youtube.com/shorts/jfKfPfyJRdk'), 'jfKfPfyJRdk');
  assert.equal(extractYouTubeVideoId('jfKfPfyJRdk'), 'jfKfPfyJRdk');
  assert.equal(extractYouTubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(isValidYouTubeVideoId('bad-id'), false);
});

test('youtubeDtoToOnlineResult and youtubeDtoToTrack map YouTube tracks cleanly', () => {
  const dto = {
    id: 'yt-AUQQQ-_4oNs',
    videoId: 'AUQQQ-_4oNs',
    title: 'Permanente',
    artist: 'angelrot',
    channel: 'NoCopyrightSounds',
    cover: 'https://i2.ytimg.com/vi/AUQQQ-_4oNs/hqdefault.jpg',
    duration: 213,
  };
  const online = youtubeDtoToOnlineResult(dto);
  assert.equal(online.provider, 'youtube');
  assert.equal(online.ytVideoId, 'AUQQQ-_4oNs');
  assert.equal(online.badgeLabel, 'YouTube');
  assert.equal(online.duration, 213);

  const track = youtubeDtoToTrack(dto);
  assert.equal(track.ytVideoId, 'AUQQQ-_4oNs');
  assert.equal(track.sampleRate, 'YouTube');
  assert.equal(track.fileUrl, undefined);
  assert.equal(track.duration, 213);
});

test('sanitizeTracksForStorage keeps YouTube/https tracks and local tracks with sourceKey (stripping transient blob URLs)', () => {
  const volatileBlobTrack: Track = {
    id: 'local-volatile',
    title: 'Local Volatile',
    artist: 'Me',
    collection: 'Disk',
    duration: 120,
    cover: '',
    fileUrl: 'blob:http://localhost:3000/abc',
  };
  const rememberedLocalTrack: Track = {
    id: 'local-saved-1',
    title: 'Offline Song',
    artist: 'Device Artist',
    collection: 'Scanned from music folder',
    duration: 195,
    cover: '',
    fileUrl: 'blob:http://localhost:3000/xyz',
    sourceKey: 'offline_song.mp3|4096|1700000000',
    isOnline: false,
    userAdded: true,
  };
  const ytTrack: Track = {
    id: 'yt-60ItHLz5WEA',
    title: 'Faded',
    artist: 'Alan Walker',
    collection: 'YouTube',
    duration: 213,
    cover: 'https://i.ytimg.com/vi/60ItHLz5WEA/hqdefault.jpg',
    ytVideoId: '60ItHLz5WEA',
    isOnline: true,
    userAdded: true,
  };
  const out = sanitizeTracksForStorage([volatileBlobTrack, rememberedLocalTrack, ytTrack, ytTrack]);
  assert.equal(out.length, 2);
  assert.equal(out[0].id, 'local-saved-1');
  assert.equal(out[0].sourceKey, 'offline_song.mp3|4096|1700000000');
  assert.equal(out[0].fileUrl, undefined); // transient blob URL stripped
  assert.equal(out[1].id, 'yt-60ItHLz5WEA');
});

test('createSavedPlaylistRecord validates name and tracks and infers source', () => {
  const ytTrack: Track = {
    id: 'yt-60ItHLz5WEA',
    title: 'Faded',
    artist: 'Alan Walker',
    collection: 'Alan Walker',
    duration: 213,
    cover: '',
    ytVideoId: '60ItHLz5WEA',
  };
  assert.equal(createSavedPlaylistRecord('   ', [ytTrack]), null);
  assert.equal(createSavedPlaylistRecord('Empty', []), null);

  const pl = createSavedPlaylistRecord('Late Night Mix', [ytTrack], { id: 'pl-1', now: 1000 });
  assert.ok(pl);
  assert.equal(pl.name, 'Late Night Mix');
  assert.equal(pl.source, 'youtube');
  assert.equal(pl.tracks.length, 1);
});

test('upsertSavedPlaylist, addTracksToSavedPlaylist, renameSavedPlaylist, and deleteSavedPlaylist work cleanly', () => {
  const t1: Track = {
    id: 'yt-1',
    title: 'Song One',
    artist: 'A',
    collection: 'YT',
    duration: 180,
    cover: '',
    ytVideoId: '11111111111',
  };
  const t2: Track = {
    id: 'yt-2',
    title: 'Song Two',
    artist: 'B',
    collection: 'YT',
    duration: 200,
    cover: '',
    ytVideoId: '22222222222',
  };

  const pl = createSavedPlaylistRecord('My YT Mix', [t1], { id: 'pl-a', now: 100 })!;
  let list = upsertSavedPlaylist([], pl);
  assert.equal(list.length, 1);

  list = addTracksToSavedPlaylist(list, 'pl-a', [t1, t2], 200);
  assert.equal(list[0].tracks.length, 2);

  list = renameSavedPlaylist(list, 'pl-a', 'Chill Vibes', 300);
  assert.equal(list[0].name, 'Chill Vibes');

  list = deleteSavedPlaylist(list, 'pl-a');
  assert.equal(list.length, 0);
});

test('mergeRememberedOnlineTracks and removeRememberedOnlineTrack persist and clean online tracks safely', () => {
  const audiusTrack: Track = {
    id: 'online-audius-99',
    title: 'Neon Horizon',
    artist: 'Kaito',
    collection: 'Audius Stream',
    duration: 210,
    cover: '',
    fileUrl: 'https://api.audius.co/v1/tracks/99/stream',
    isOnline: true,
    userAdded: true,
    liked: true,
  };
  const ytTrack: Track = {
    id: 'yt-60ItHLz5WEA',
    title: 'Faded',
    artist: 'Alan Walker',
    collection: 'YouTube',
    duration: 0,
    cover: '',
    ytVideoId: '60ItHLz5WEA',
    isOnline: true,
    userAdded: true,
    liked: false,
  };
  const localBlob: Track = {
    id: 'local-blob-1',
    title: 'Local',
    artist: 'Me',
    collection: 'Disk',
    duration: 120,
    cover: '',
    fileUrl: 'blob:http://localhost:3000/123',
    isOnline: false,
    userAdded: true,
  };

  assert.equal(isOnlineTrackDurable(audiusTrack), true);
  assert.equal(isOnlineTrackDurable(ytTrack), true);
  assert.equal(isOnlineTrackDurable(localBlob), false);

  let remembered = mergeRememberedOnlineTracks([], [audiusTrack, ytTrack, localBlob]);
  assert.equal(remembered.length, 2);

  // Re-adding with updated duration preserves liked flag and avoids duplicates
  remembered = mergeRememberedOnlineTracks(remembered, [
    { ...audiusTrack, liked: false },
    { ...ytTrack, duration: 213 },
  ]);
  assert.equal(remembered.length, 2);
  assert.equal(remembered[0].liked, true);
  assert.equal(remembered[1].duration, 213);

  remembered = removeRememberedOnlineTrack(remembered, 'online-audius-99');
  assert.deepEqual(
    remembered.map((t) => t.id),
    ['yt-60ItHLz5WEA']
  );
});

test('filterOutDeletedScannedFiles keeps deleted scanned tracks skipped across rescans', () => {
  const fileA = { name: '01-intro.mp3', size: 1024, lastModified: 1000 };
  const fileB = { name: '02-groove.mp3', size: 2048, lastModified: 2000 };
  const fileC = { name: '03-outro.flac', size: 4096, lastModified: 3000 };

  const keyB = buildLocalFileKey(fileB);
  assert.equal(keyB, '02-groove.mp3|2048|2000');

  let deleted = addDeletedScannedKeys(new Set(), [keyB]);
  const afterRescan = filterOutDeletedScannedFiles([fileA, fileB, fileC], deleted);
  assert.deepEqual(
    afterRescan.map((f) => f.name),
    ['01-intro.mp3', '03-outro.flac']
  );

  // Explicitly re-adding fileB clears its deleted tombstone
  deleted = removeDeletedScannedKeys(deleted, [keyB]);
  assert.equal(filterOutDeletedScannedFiles([fileA, fileB, fileC], deleted).length, 3);
});

test('buildMediaMetadataInit maps online track metadata safely and blocks unsafe artwork URLs', () => {
  assert.equal(buildMediaMetadataInit(null), null);

  const safeMeta = buildMediaMetadataInit({
    id: 'yt-60ItHLz5WEA',
    title: 'Faded',
    artist: 'Alan Walker',
    collection: 'YouTube',
    duration: 213,
    cover: 'https://i.ytimg.com/vi/60ItHLz5WEA/hqdefault.jpg',
    ytVideoId: '60ItHLz5WEA',
  });
  assert.ok(safeMeta);
  assert.equal(safeMeta.title, 'Faded');
  assert.equal(safeMeta.artist, 'Alan Walker');
  assert.equal(safeMeta.album, 'YouTube');
  assert.equal(safeMeta.artwork.length, 3);
  assert.equal(safeMeta.artwork[0].src, 'https://i.ytimg.com/vi/60ItHLz5WEA/hqdefault.jpg');

  const unsafeCoverMeta = buildMediaMetadataInit({
    id: 'online-1',
    title: 'Track',
    artist: 'Artist',
    collection: 'Stream',
    duration: 120,
    cover: 'javascript:alert(1)',
  });
  assert.ok(unsafeCoverMeta);
  assert.equal(unsafeCoverMeta.artwork.length, 0);
});

test('computeMediaPositionState clamps position and ignores invalid durations', () => {
  assert.equal(computeMediaPositionState(0, 10, 1), null);
  assert.equal(computeMediaPositionState(Number.NaN, 10, 1), null);

  assert.deepEqual(computeMediaPositionState(200, 350, 1.25), {
    duration: 200,
    playbackRate: 1.25,
    position: 200,
  });

  assert.deepEqual(computeMediaPositionState(180, -5, 0), {
    duration: 180,
    playbackRate: 1,
    position: 0,
  });
});

test('shouldAutoResumeBackgroundYouTube triggers only when playing video pauses while document is hidden', () => {
  assert.equal(shouldAutoResumeBackgroundYouTube(true, true, 2), true);
  assert.equal(shouldAutoResumeBackgroundYouTube(false, true, 2), false);
  assert.equal(shouldAutoResumeBackgroundYouTube(true, false, 2), false);
  assert.equal(shouldAutoResumeBackgroundYouTube(true, true, 1), false);
  assert.equal(shouldAutoResumeBackgroundYouTube(true, true, 0), false);
});

test('createSilentWavDataUrl builds a genuinely silent 1-second mono PCM WAV data URL', () => {
  const dataUrl = createSilentWavDataUrl(1, 8000);
  assert.ok(dataUrl.startsWith('data:audio/wav;base64,'));
  const raw = Buffer.from(dataUrl.slice('data:audio/wav;base64,'.length), 'base64');
  assert.equal(raw.toString('ascii', 0, 4), 'RIFF');
  assert.equal(raw.toString('ascii', 8, 12), 'WAVE');
  assert.equal(raw.toString('ascii', 36, 40), 'data');
  assert.equal(raw.readUInt32LE(40), 8000);
  assert.equal(raw.length, 8044);
  // Every PCM sample must be 128 (zero amplitude silence — no clicks or buzz)
  for (let i = 44; i < raw.length; i++) {
    assert.equal(raw[i], 128);
  }
});

test('isMobileAutoplayStalled and canRetryBackgroundResume detect mobile stalls and bound retries', () => {
  assert.equal(isMobileAutoplayStalled(true, -1), true);
  assert.equal(isMobileAutoplayStalled(true, 5), true);
  assert.equal(isMobileAutoplayStalled(true, 2), true);
  assert.equal(isMobileAutoplayStalled(true, 1), false);
  assert.equal(isMobileAutoplayStalled(true, 3), false);
  assert.equal(isMobileAutoplayStalled(false, 5), false);

  assert.equal(canRetryBackgroundResume(0, 4), true);
  assert.equal(canRetryBackgroundResume(3, 4), true);
  assert.equal(canRetryBackgroundResume(4, 4), false);
  assert.equal(canRetryBackgroundResume(-1, 4), false);
});

test('DEFAULT_VOLUME is full (1.0) and shouldClearFiltersForLocate detects hidden playing track', () => {
  assert.equal(DEFAULT_VOLUME, 1);
  // Active track is hidden by a filter -> should clear filters
  assert.equal(
    shouldClearFiltersForLocate([sampleTracks[1]], sampleTracks, '1'),
    true
  );
  // Active track is already visible -> keep current view
  assert.equal(
    shouldClearFiltersForLocate([sampleTracks[0], sampleTracks[1]], sampleTracks, '1'),
    false
  );
  // No active track or missing from library -> do not clear filters
  assert.equal(shouldClearFiltersForLocate([], sampleTracks, null), false);
  assert.equal(shouldClearFiltersForLocate([], sampleTracks, 'missing-id'), false);
});

test('extractYouTubePlaylistId parses YouTube, YouTube Music, watch+list, and bare playlist IDs', () => {
  assert.deepEqual(
    extractYouTubePlaylistId('https://www.youtube.com/playlist?list=PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj'),
    { playlistId: 'PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj' }
  );
  assert.deepEqual(
    extractYouTubePlaylistId('https://music.youtube.com/playlist?list=OLAK5uy_n9x8y7z6a5b4c3d2e1f0g'),
    { playlistId: 'OLAK5uy_n9x8y7z6a5b4c3d2e1f0g' }
  );
  assert.deepEqual(
    extractYouTubePlaylistId('https://www.youtube.com/watch?v=K4DyBUG242c&list=RDK4DyBUG242c&index=2'),
    { playlistId: 'RDK4DyBUG242c', seedVideoId: 'K4DyBUG242c' }
  );
  assert.deepEqual(
    extractYouTubePlaylistId('PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj'),
    { playlistId: 'PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj' }
  );
  // Scheme-less URLs, YouTube Music /browse/VL... links, and RD mixes without &v=
  assert.deepEqual(
    extractYouTubePlaylistId('youtube.com/playlist?list=PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj'),
    { playlistId: 'PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj' }
  );
  assert.deepEqual(
    extractYouTubePlaylistId('https://music.youtube.com/browse/VLPLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj'),
    { playlistId: 'PLRBp0Fe2Gpgn8Y9qI-p0aTxVtw8onBSFj' }
  );
  assert.deepEqual(
    extractYouTubePlaylistId('https://www.youtube.com/playlist?list=RDK4DyBUG242c'),
    { playlistId: 'RDK4DyBUG242c', seedVideoId: 'K4DyBUG242c' }
  );
  // Single video URL or plain search words must not be treated as playlist IDs
  assert.equal(extractYouTubePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubePlaylistId('lofi chill beats'), null);
  assert.equal(extractYouTubePlaylistId('https://example.com/playlist?list=PL123456789012'), null);

  assert.equal(formatYouTubePlaylistCount(0), 'Playlist');
  assert.equal(formatYouTubePlaylistCount(1), '1 song');
  assert.equal(formatYouTubePlaylistCount(25), '25 songs');
});

test('getRgbBarColor sweeps full RGB spectrum hues and respects palette offset', () => {
  const first = getRgbBarColor(0, 16, 'sunset');
  const mid = getRgbBarColor(8, 16, 'sunset');
  const last = getRgbBarColor(15, 16, 'sunset');
  assert.notEqual(first.hue, mid.hue);
  assert.notEqual(mid.hue, last.hue);
  assert.ok(first.start.startsWith('hsl('));
  assert.ok(first.end.startsWith('hsl('));
  assert.notEqual(getRgbBarColor(0, 16, 'aurora').hue, first.hue);
});

test('computeEdgeSpectrumLevels returns resting bars when idle, standby monitor wave when paused+monitor, and dynamic stereo bars when playing', () => {
  const idle = computeEdgeSpectrumLevels([0.8, 0.6, 0.4, 0.2], 12, false, false, 0);
  assert.equal(idle.left.length, 12);
  assert.equal(idle.right.length, 12);
  assert.ok(idle.left.every((v) => v === 0.14));
  assert.ok(idle.right.every((v) => v === 0.14));

  const standbyMonitor = computeEdgeSpectrumLevels([0.12, 0.12], 12, false, true, 4);
  assert.ok(standbyMonitor.left.some((v) => v > 0.2));
  assert.ok(standbyMonitor.right.some((v) => v > 0.2));

  const playing = computeEdgeSpectrumLevels([0.9, 0.7, 0.5, 0.3], 12, true, false, 5);
  const playingBoosted = computeEdgeSpectrumLevels([0.9, 0.7, 0.5, 0.3], 12, true, true, 5);
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  assert.ok(avg(playing.left) > 0.4);
  assert.ok(avg(playingBoosted.left) >= avg(playing.left));
  assert.ok(playingBoosted.left.every((v) => v >= 0.16 && v <= 1));
  assert.ok(playingBoosted.right.every((v) => v >= 0.16 && v <= 1));
});

test('synthesizeBeatSpectrum produces rhythmic kick/snare/hi-hat contour across dense lines', () => {
  const onDownbeat = synthesizeBeatSpectrum(40, 10, 1);
  const offBeat = synthesizeBeatSpectrum(40, 420, 1);
  assert.equal(onDownbeat.length, 40);
  assert.ok(onDownbeat.every((v) => v >= 0.1 && v <= 0.98));
  // Kick impact on bass bars should be significantly stronger right on downbeat than late in decay
  assert.ok(onDownbeat[2] > offBeat[2] + 0.25);

  const muted = synthesizeBeatSpectrum(40, 10, 0);
  assert.ok(muted.every((v) => v === 0.1));
  assert.ok(muted[2] < onDownbeat[2]);
});

test('applyBeatEmphasis detects sudden bass transients and pulses levels cleanly', () => {
  const calm = applyBeatEmphasis([0.2, 0.2, 0.15, 0.15, 0.1, 0.1], 0.22, 1);
  assert.equal(calm.beatPulse, 0);

  const muted = applyBeatEmphasis([0.85, 0.78, 0.4, 0.3, 0.2, 0.15], 0.22, 0);
  assert.equal(muted.beatPulse, 0);
  assert.ok(muted.levels.every((v) => v === 0.1));

  const kick = applyBeatEmphasis([0.85, 0.78, 0.4, 0.3, 0.2, 0.15], 0.22, 1);
  assert.ok(kick.beatPulse > 0.5);
  assert.ok(kick.nextAvgBass > 0.22);
  assert.ok(kick.levels[0] > calm.levels[0]);
});

test('mapLogFrequencyBins maps bass and treble peaks accurately and keeps silence flat', () => {
  const silent = new Uint8Array(256);
  const silentOut = mapLogFrequencyBins(silent, 24, 44100);
  assert.equal(silentOut.length, 24);
  assert.ok(silentOut.every((v) => v === 0));

  // Pure low-bass spike around bin 1 (~86 Hz)
  const bassOnly = new Uint8Array(256);
  bassOnly[1] = 240;
  const bassOut = mapLogFrequencyBins(bassOnly, 24, 44100);
  assert.ok(bassOut[2] > 0.6);
  assert.ok(bassOut[20] === 0);

  // Pure high-treble spike around bin 140 (~12 kHz)
  const trebleOnly = new Uint8Array(256);
  trebleOnly[140] = 220;
  const trebleOut = mapLogFrequencyBins(trebleOnly, 24, 44100);
  assert.ok(trebleOut[2] === 0);
  assert.ok(trebleOut[20] > 0.6 || trebleOut[21] > 0.6 || trebleOut[22] > 0.6);

  // Silence during active playback keeps edge rails at rest instead of rippling
  const silentEdge = computeEdgeSpectrumLevels([0, 0, 0, 0], 12, true, true, 5);
  assert.ok(silentEdge.left.every((v) => v === 0.14));
  assert.ok(silentEdge.right.every((v) => v === 0.14));
});

test('isEdgeSpectrumActive disables side speaker monitor whenever turned off even while playing', () => {
  assert.equal(isEdgeSpectrumActive(true, true, false), true);
  assert.equal(isEdgeSpectrumActive(true, false, true), true);
  assert.equal(isEdgeSpectrumActive(true, false, false), false);
  assert.equal(isEdgeSpectrumActive(false, true, false), false);
  assert.equal(isEdgeSpectrumActive(false, false, true), false);
  assert.equal(isEdgeSpectrumActive(false, true, true), false);
});

test('parseSideMonitorSetting defaults to true and respects explicit off values', () => {
  assert.equal(parseSideMonitorSetting(null), true);
  assert.equal(parseSideMonitorSetting(undefined), true);
  assert.equal(parseSideMonitorSetting('true'), true);
  assert.equal(parseSideMonitorSetting('false'), false);
  assert.equal(parseSideMonitorSetting('off'), false);
  assert.equal(parseSideMonitorSetting('0'), false);
});

test('extractSvgCoverColors extracts distinct restrained album colors per SVG artwork', () => {
  const awakening = extractSvgCoverColors(COVER_AWAKENING);
  const cascading = extractSvgCoverColors(COVER_CASCADING);
  const sky = extractSvgCoverColors(COVER_ENDLESS_SKY);

  assert.ok(awakening && awakening.length === 3);
  assert.ok(cascading && cascading.length === 3);
  assert.ok(sky && sky.length === 3);
  assert.ok(awakening.every((c) => c.startsWith('rgba(')));
  assert.notDeepEqual(awakening, sky);
  assert.notDeepEqual(cascading, sky);
  assert.equal(extractSvgCoverColors('https://i.ytimg.com/vi/abc/hqdefault.jpg'), null);
});

test('extractDominantColorsFromPixels finds top quantized tones and handles empty input', () => {
  assert.equal(extractDominantColorsFromPixels(new Uint8ClampedArray(0)), null);
  const pixels = new Uint8ClampedArray([
    68, 124, 196, 255,
    70, 126, 198, 255,
    185, 112, 126, 255,
    255, 255, 255, 255, // ignored near-white
    0, 0, 0, 0, // ignored transparent
  ]);
  const colors = extractDominantColorsFromPixels(pixels);
  assert.ok(colors && colors.length === 3);
  assert.ok(colors.every((c) => c.startsWith('rgba(')));
});

test('deriveFallbackAlbumColors is deterministic per seed and distinct across tracks', () => {
  const a1 = deriveFallbackAlbumColors('https://cdn.example.com/album-a.jpg');
  const a2 = deriveFallbackAlbumColors('https://cdn.example.com/album-a.jpg');
  const b = deriveFallbackAlbumColors('https://cdn.example.com/album-b.jpg');
  assert.deepEqual(a1, a2);
  assert.notDeepEqual(a1, b);
});

test('shouldFetchOnlineSuggestions allows word queries and skips URLs or single chars', () => {
  assert.equal(shouldFetchOnlineSuggestions('a'), false);
  assert.equal(shouldFetchOnlineSuggestions(' '), false);
  assert.equal(shouldFetchOnlineSuggestions('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), false);
  assert.equal(shouldFetchOnlineSuggestions('PL1234567890abcdef'), false);
  assert.equal(shouldFetchOnlineSuggestions('lo'), true);
  assert.equal(shouldFetchOnlineSuggestions('love '), true);
});

test('buildLocalWordSuggestions gives word-by-word song and playlist completions', () => {
  const yt = buildLocalWordSuggestions('love ', 'youtube');
  assert.ok(yt.length >= 4);
  assert.ok(yt.some((s) => s.toLowerCase().includes('love')));

  const playlists = buildLocalWordSuggestions('chill ', 'youtube-playlists');
  assert.ok(playlists.some((s) => s.toLowerCase().includes('playlist') || s.toLowerCase().includes('mix')));

  const customWord = buildLocalWordSuggestions('midnight ', 'free');
  assert.ok(customWord.some((s) => s.startsWith('midnight ')));
});

test('mergeOnlineSuggestions deduplicates remote and local items and removes exact query or URLs', () => {
  const merged = mergeOnlineSuggestions(
    'lofi',
    ['Lofi', 'lofi hip hop radio', 'https://youtube.com/watch?v=abc', 'lofi beats'],
    ['lofi beats', 'lofi sleep music'],
    6
  );
  assert.deepEqual(merged, ['lofi hip hop radio', 'lofi beats', 'lofi sleep music']);
});

test('getCanonicalShareUrl and buildOnlineTrackSharePayload build canonical YouTube, Spotify, and stream share links', () => {
  const yt = buildOnlineTrackSharePayload({
    title: 'Dreamy Horizon',
    artist: 'NCS',
    ytVideoId: 'dQw4w9WgXcQ',
  });
  assert.equal(yt.url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.ok(yt.clipboardText.includes('Dreamy Horizon'));

  const sp = buildOnlineTrackSharePayload({
    title: 'Midnight',
    artist: 'Artist',
    spotifyUri: 'spotify:track:3n3Ppam7vgaVa1iaRUc9Lp',
  });
  assert.equal(sp.url, 'https://open.spotify.com/track/3n3Ppam7vgaVa1iaRUc9Lp');

  const direct = buildOnlineTrackSharePayload({
    title: 'Open Track',
    artist: 'Indie',
    streamUrl: 'https://cdn.example.com/music/open-track.mp3',
  });
  assert.equal(direct.url, 'https://cdn.example.com/music/open-track.mp3');

  assert.equal(
    getCanonicalShareUrl({
      title: 'Local File',
      artist: 'User',
      fileUrl: 'blob:http://localhost:3000/1234',
    }),
    ''
  );
});

test('detectPwaPlatform, isStandaloneDisplayMode, and resolveInstallAction classify Android, iOS, and standalone apps cleanly', () => {
  assert.equal(
    detectPwaPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36'),
    'android'
  );
  assert.equal(
    detectPwaPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'),
    'ios'
  );
  assert.equal(
    detectPwaPlatform('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'),
    'desktop'
  );

  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);

  assert.equal(resolveInstallAction({ isInstalled: true, hasDeferredPrompt: true, platform: 'android' }), 'hidden');
  assert.equal(resolveInstallAction({ isInstalled: false, hasDeferredPrompt: true, platform: 'android' }), 'prompt');
  assert.equal(resolveInstallAction({ isInstalled: false, hasDeferredPrompt: false, platform: 'android' }), 'android-guide');
  assert.equal(resolveInstallAction({ isInstalled: false, hasDeferredPrompt: false, platform: 'ios' }), 'ios-guide');
  assert.equal(resolveInstallAction({ isInstalled: false, hasDeferredPrompt: false, platform: 'desktop' }), 'desktop-guide');
});

test('shouldUseAndroidAppLayout and Android helper utilities classify mobile, standalone Android, and mini-player states cleanly', () => {
  assert.equal(
    shouldUseAndroidAppLayout({ viewportWidth: 390, platform: 'android', isStandalone: false }),
    true
  );
  assert.equal(
    shouldUseAndroidAppLayout({ viewportWidth: 412, platform: 'desktop', isStandalone: false }),
    true
  );
  assert.equal(
    shouldUseAndroidAppLayout({ viewportWidth: 1024, platform: 'android', isStandalone: true }),
    true
  );
  assert.equal(
    shouldUseAndroidAppLayout({ viewportWidth: 1440, platform: 'desktop', isStandalone: false }),
    false
  );
  assert.equal(
    shouldUseAndroidAppLayout({
      viewportWidth: 1440,
      platform: 'desktop',
      isStandalone: false,
      preference: 'android',
    }),
    true
  );
  assert.equal(
    shouldUseAndroidAppLayout({
      viewportWidth: 390,
      platform: 'android',
      isStandalone: true,
      preference: 'desktop',
    }),
    false
  );

  assert.equal(shouldShowAndroidMiniPlayer('now-playing', true), false);
  assert.equal(shouldShowAndroidMiniPlayer('library', true), true);
  assert.equal(shouldShowAndroidMiniPlayer('library', false), false);
  assert.equal(shouldShowAndroidMiniPlayer('albums', true), true);

  assert.equal(getAndroidTopBarTitle('now-playing', 5), 'Now Playing');
  assert.equal(getAndroidTopBarTitle('library', 5), 'Library (5)');
  assert.equal(getAndroidTopBarTitle('library', 0), 'Library');
  assert.equal(getAndroidTopBarTitle('albums', 2), 'Albums');

  const mini = getAndroidMiniPlayerState(
    {
      id: 't1',
      title: 'Midnight Drift',
      artist: 'Aether',
      collection: 'Nocturne',
      duration: 200,
      cover: 'https://example.com/art.jpg',
    },
    50,
    true,
    'fallback.svg'
  );
  assert.equal(mini.hasTrack, true);
  assert.equal(mini.title, 'Midnight Drift');
  assert.equal(mini.subtitle, 'Aether');
  assert.equal(mini.progressPercent, 25);
  assert.equal(mini.canControl, true);
});

test('themeMode supports system default, normalizes, cycles, and resolves logo tokens', () => {
  assert.equal(DEFAULT_THEME_MODE, 'system');
  assert.equal(normalizeThemeMode(null), 'dark');
  assert.equal(normalizeThemeMode('system'), 'system');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('unknown'), 'dark');

  assert.equal(resolveThemeMode('system', true), 'dark');
  assert.equal(resolveThemeMode('system', false), 'light');
  assert.equal(resolveThemeMode('dark', false), 'dark');
  assert.equal(resolveThemeMode('light', true), 'light');

  assert.equal(toggleThemeMode('dark'), 'light');
  assert.equal(toggleThemeMode('light'), 'system');
  assert.equal(toggleThemeMode('system'), 'dark');

  const darkTokens = getLogoThemeTokens('dark');
  const lightTokens = getLogoThemeTokens('light');
  assert.equal(darkTokens.navFrameBg, '#0f1726');
  assert.equal(darkTokens.navPillColor, '#22d3ee');
  assert.equal(darkTokens.navGlowGold, '#f59e0b');
  assert.equal(lightTokens.navFrameBg, '#ffffff');
  assert.equal(lightTokens.navPillColor, '#0284c7');

  assert.equal(getAmbientNavPillColor('sunset', 'dark'), '#FB7185');
  assert.equal(getAmbientNavPillColor('sunset', 'light'), '#E11D48');
  assert.equal(getAmbientNavPillColor('deep-ocean', 'dark'), '#38BDF8');
  assert.equal(getAmbientNavPillColor('neon-pulse', 'dark'), '#C084FC');
  assert.equal(getAmbientNavPillColor('aurora', 'dark'), '#2DD4BF');
  assert.equal(getAmbientNavPillColor('off', 'dark'), darkTokens.navPillColor);
  assert.equal(getAmbientNavPillColor('off', 'light'), lightTokens.navPillColor);
});

test('custom playlists support empty creation, local device source inference, and removing individual tracks', () => {
  const localTrack: Track = {
    id: 'local-1',
    title: 'Road Song',
    artist: 'Device Band',
    collection: 'Device',
    duration: 210,
    cover: '',
    sourceKey: 'road.mp3|1234|1000',
    isOnline: false,
  };
  const ytTrack: Track = {
    id: 'yt-1',
    title: 'Online Hit',
    artist: 'Artist',
    collection: 'YouTube',
    duration: 180,
    cover: '',
    ytVideoId: '11111111111',
    isOnline: true,
  };

  const emptyPl = createSavedPlaylistRecord('My Empty Mix', [], { id: 'pl-empty', allowEmpty: true });
  assert.ok(emptyPl);
  assert.equal(emptyPl.tracks.length, 0);

  assert.equal(inferPlaylistSource([localTrack]), 'local');
  assert.equal(inferPlaylistSource([ytTrack]), 'youtube');
  assert.equal(inferPlaylistSource([localTrack, ytTrack]), 'mixed');

  let list = upsertSavedPlaylist([], emptyPl);
  list = addTracksToSavedPlaylist(list, 'pl-empty', [localTrack, ytTrack]);
  assert.equal(list[0].tracks.length, 2);
  assert.equal(list[0].source, 'mixed');

  list = removeTrackFromSavedPlaylist(list, 'pl-empty', 'yt-1');
  assert.equal(list[0].tracks.length, 1);
  assert.equal(list[0].source, 'local');
});

test('backgroundPlay helpers parse settings, gate OS pauses cleanly, and compute progressive retry delays', () => {
  assert.equal(parseBackgroundPlaySetting(null, true), true);
  assert.equal(parseBackgroundPlaySetting('false', true), false);
  assert.equal(parseBackgroundPlaySetting('off', true), false);
  assert.equal(parseBackgroundPlaySetting('on', false), true);

  assert.equal(
    shouldAutoResumeBackgroundYouTubeAudio({
      enabled: true,
      wantPlaying: true,
      isDocumentHidden: true,
      ytState: 2,
      externalPausedByOs: false,
      attempts: 0,
    }),
    true
  );

  // Lock-screen pause / phone call must NOT fight OS pause
  assert.equal(
    shouldAutoResumeBackgroundYouTubeAudio({
      enabled: true,
      wantPlaying: true,
      isDocumentHidden: true,
      ytState: 2,
      externalPausedByOs: true,
      attempts: 0,
    }),
    false
  );

  // Disabled background play setting stops auto-resume
  assert.equal(
    shouldAutoResumeBackgroundYouTubeAudio({
      enabled: false,
      wantPlaying: true,
      isDocumentHidden: true,
      ytState: 2,
      externalPausedByOs: false,
      attempts: 0,
    }),
    false
  );

  // Bounds retry attempts
  assert.equal(
    shouldAutoResumeBackgroundYouTubeAudio({
      enabled: true,
      wantPlaying: true,
      isDocumentHidden: true,
      ytState: 2,
      externalPausedByOs: false,
      attempts: MAX_BG_RESUME_ATTEMPTS,
    }),
    false
  );

  assert.ok(getBackgroundResumeDelayMs(0) < getBackgroundResumeDelayMs(4));
  assert.equal(
    shouldRunExternalKeepalive({ backgroundPlayEnabled: true, isPlaying: true, isExternalStream: true }),
    true
  );
  assert.equal(
    shouldRunExternalKeepalive({ backgroundPlayEnabled: false, isPlaying: true, isExternalStream: true }),
    false
  );

  assert.equal(formatPocketClock(new Date(2026, 0, 1, 14, 5)), '02:05 PM');
});

test('sanitizePlaybackPosition floors and clamps saved song timestamp across app restarts', () => {
  assert.equal(sanitizePlaybackPosition(-4, 180), 0);
  assert.equal(sanitizePlaybackPosition(Number.NaN, 180), 0);
  assert.equal(sanitizePlaybackPosition(42.9, 180), 42);
  assert.equal(sanitizePlaybackPosition(250, 180), 180);
  assert.equal(sanitizePlaybackPosition(75.4, 0), 75);
});

test('normalizeDeviceVolume converts Android percentages, ratios, and fractions safely', () => {
  assert.equal(normalizeDeviceVolume(0), 0);
  assert.equal(normalizeDeviceVolume(0.5), 0.5);
  assert.equal(normalizeDeviceVolume(75), 0.75);
  assert.equal(normalizeDeviceVolume(120), 1);
  assert.equal(normalizeDeviceVolume(-10), 0);
  assert.equal(normalizeDeviceVolume(8, 16), 0.5);
  assert.equal(normalizeDeviceVolume(15, 15), 1);
  assert.equal(normalizeDeviceVolume(Number.NaN), 0);
});

test('offlinePlayback allows only device-downloaded songs and rejects online/YouTube/Spotify/synth tracks', () => {
  const deviceSaved: Track = {
    id: 'local-1',
    title: 'Saved MP3',
    artist: 'Phone Artist',
    collection: 'Device',
    duration: 210,
    cover: '',
    sourceKey: 'saved.mp3|1024|170000',
    isOnline: false,
  };
  const liveBlob: Track = {
    id: 'local-2',
    title: 'Picked WAV',
    artist: 'Phone Artist',
    collection: 'Device',
    duration: 180,
    cover: '',
    fileUrl: 'blob:http://localhost:3000/abc',
    isOnline: false,
  };
  const ytTrack: Track = {
    id: 'yt-1',
    title: 'YT Song',
    artist: 'Artist',
    collection: 'YouTube',
    duration: 200,
    cover: '',
    ytVideoId: '11111111111',
    isOnline: true,
  };
  const streamTrack: Track = {
    id: 'online-1',
    title: 'HTTP Stream',
    artist: 'Artist',
    collection: 'Stream',
    duration: 150,
    cover: '',
    fileUrl: 'https://cdn.example.com/song.mp3',
    isOnline: true,
  };
  const synthSample: Track = {
    id: 'demo-1',
    title: 'Awakening',
    artist: 'Horizon Blue',
    collection: 'Dreamscape',
    duration: 245,
    cover: '',
    rootFreq: 220,
  };

  assert.equal(isOfflinePlayableTrack(deviceSaved), true);
  assert.equal(isOfflinePlayableTrack(liveBlob), true);
  assert.equal(isOfflinePlayableTrack(ytTrack), false);
  assert.equal(isOfflinePlayableTrack(streamTrack), false);
  assert.equal(isOfflinePlayableTrack(synthSample), false);

  const all = [ytTrack, deviceSaved, streamTrack, liveBlob, synthSample];
  assert.deepEqual(
    filterOfflinePlayableTracks(all).map((t) => t.id),
    ['local-1', 'local-2']
  );
  assert.equal(resolveOfflineCurrentTrackId(all, 'yt-1'), 'local-1');
  assert.equal(resolveOfflineCurrentTrackId(all, 'local-2'), 'local-2');
  assert.equal(resolveOfflineCurrentTrackId([ytTrack, synthSample], 'yt-1'), null);
});

test('trackMetadata overrides and custom playlist cover photos persist cleanly', () => {
  const baseTrack: Track = {
    id: 'local-edit-1',
    sourceKey: 'file:song.mp3:100',
    title: 'Original Title',
    artist: 'Original Artist',
    collection: 'Original Album',
    duration: 180,
    cover: 'https://example.com/old.jpg',
  };

  let overrides = upsertTrackMetaOverride({}, baseTrack, {
    title: 'My Custom Title',
    artist: 'My Artist',
    collection: 'My Album',
    cover: 'data:image/jpeg;base64,/9j/4AAQ',
    genre: 'Lo-Fi',
    year: '2026',
    notes: 'Road trip favorite',
  });

  const decorated = applyTrackMetaOverride(baseTrack, overrides);
  assert.equal(decorated.title, 'My Custom Title');
  assert.equal(decorated.artist, 'My Artist');
  assert.equal(decorated.collection, 'My Album');
  assert.equal(decorated.cover, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(decorated.genre, 'Lo-Fi');
  assert.equal(decorated.year, '2026');
  assert.equal(decorated.notes, 'Road trip favorite');

  // Safe image URL check rejects unsafe schemes
  assert.equal(sanitizeImageUrlInput('javascript:alert(1)'), undefined);
  assert.equal(sanitizeImageUrlInput('https://example.com/cover.png'), 'https://example.com/cover.png');

  // Explicit cover removal clears original cover photo persistently
  const removedCoverOverrides = upsertTrackMetaOverride(overrides, baseTrack, { cover: '' });
  assert.equal(applyTrackMetaOverride(baseTrack, removedCoverOverrides).cover, '');

  // Reset restores original
  overrides = removeTrackMetaOverride(overrides, baseTrack);
  assert.equal(applyTrackMetaOverride(baseTrack, overrides).title, 'Original Title');

  // Playlist custom cover photo update & clear
  const pl = {
    id: 'pl-cover',
    name: 'Road Trip',
    tracks: [baseTrack],
    createdAt: 1,
    updatedAt: 1,
    source: 'local' as const,
  };
  const withCover = updateSavedPlaylistMeta(
    [pl],
    'pl-cover',
    { name: 'Night Drive', cover: 'data:image/jpeg;base64,abc123' },
    500
  );
  assert.equal(withCover[0].name, 'Night Drive');
  assert.equal(withCover[0].cover, 'data:image/jpeg;base64,abc123');
  assert.equal(withCover[0].updatedAt, 500);

  const cleared = updateSavedPlaylistMeta(withCover, 'pl-cover', { cover: '' }, 600);
  assert.equal(cleared[0].cover, undefined);
});

test('getPlaylistCollageCovers builds a deterministic random 4-photo collage for custom playlists', () => {
  const mk = (id: string, cover: string): Track => ({
    id,
    title: id,
    artist: 'Artist',
    collection: 'Album',
    duration: 120,
    cover,
  });

  // Empty -> fallback
  assert.deepEqual(getPlaylistCollageCovers([], 'pl-empty', 'fallback.jpg'), ['fallback.jpg']);
  // Single unique cover -> 1 photo
  assert.deepEqual(
    getPlaylistCollageCovers([mk('1', 'a.jpg'), mk('2', 'a.jpg')], 'pl-one', 'fallback.jpg'),
    ['a.jpg']
  );
  // Two covers -> 4-slot 2x2 collage
  const two = getPlaylistCollageCovers([mk('1', 'a.jpg'), mk('2', 'b.jpg')], 'pl-two');
  assert.equal(two.length, 4);
  assert.ok(two.includes('a.jpg') && two.includes('b.jpg'));

  // Six distinct covers -> picks 4 distinct covers deterministically for same seed
  const sixTracks = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'].map((c, i) =>
    mk(`t-${i}`, c)
  );
  const runA = getPlaylistCollageCovers(sixTracks, 'pl-mix-alpha');
  const runB = getPlaylistCollageCovers(sixTracks, 'pl-mix-alpha');
  assert.equal(runA.length, 4);
  assert.equal(new Set(runA).size, 4);
  assert.deepEqual(runA, runB);
});



