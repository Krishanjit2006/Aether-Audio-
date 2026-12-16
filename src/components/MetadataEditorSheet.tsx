import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { DEFAULT_USER_MUSIC_COVER } from '../data/defaultTracks';
import { SavedPlaylist, Track } from '../types/player';
import {
  compressImageFileToDataUrl,
  sanitizeImageUrlInput,
} from '../utils/trackMetadata';
import { PlaylistCoverThumb } from './PlaylistCoverThumb';

export type MetadataEditorTarget =
  | { kind: 'track'; track: Track; hasOverride?: boolean }
  | { kind: 'playlist'; playlist: SavedPlaylist };

interface MetadataEditorSheetProps {
  target: MetadataEditorTarget | null;
  onClose: () => void;
  onSaveTrack: (
    track: Track,
    patch: {
      title: string;
      artist: string;
      collection: string;
      cover: string;
      genre: string;
      year: string;
      notes: string;
    }
  ) => void;
  onResetTrack?: (track: Track) => void;
  onSavePlaylist: (
    playlistId: string,
    patch: { name: string; cover: string }
  ) => void;
}

export const MetadataEditorSheet: React.FC<MetadataEditorSheetProps> = ({
  target,
  onClose,
  onSaveTrack,
  onResetTrack,
  onSavePlaylist,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [collection, setCollection] = useState('');
  const [cover, setCover] = useState('');
  const [genre, setGenre] = useState('');
  const [year, setYear] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  useEffect(() => {
    if (!target) return;
    setError(null);
    setIsProcessingImage(false);
    if (target.kind === 'track') {
      const t = target.track;
      setTitle(t.title || '');
      setArtist(t.artist || '');
      setCollection(t.collection || '');
      setCover(t.cover || '');
      setGenre(t.genre || '');
      setYear(t.year || '');
      setNotes(t.notes || '');
    } else {
      const pl = target.playlist;
      setTitle(pl.name || '');
      setCover(pl.cover || '');
      setArtist('');
      setCollection('');
      setGenre('');
      setYear('');
      setNotes('');
    }
  }, [target]);

  if (!target) return null;

  const isTrack = target.kind === 'track';
  const fallbackCover = isTrack
    ? DEFAULT_USER_MUSIC_COVER
    : target.playlist.tracks[0]?.cover || DEFAULT_USER_MUSIC_COVER;
  const previewCover = sanitizeImageUrlInput(cover) || fallbackCover;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please pick a valid image file (PNG, JPG, WebP).');
      return;
    }
    setError(null);
    setIsProcessingImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 360, 0.82);
      setCover(dataUrl);
    } catch {
      setError('Could not process that image. Try another photo.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError(isTrack ? 'Track name is required.' : 'Playlist name is required.');
      return;
    }
    const trimmedCover = cover.trim();
    if (trimmedCover && !sanitizeImageUrlInput(trimmedCover)) {
      setError('Enter a valid image URL (https://...) or upload a photo.');
      return;
    }
    if (isTrack) {
      onSaveTrack(target.track, {
        title: trimmedTitle,
        artist: artist.trim() || target.track.artist || 'Unknown Artist',
        collection: collection.trim() || target.track.collection || 'Custom',
        cover: trimmedCover,
        genre: genre.trim(),
        year: year.trim(),
        notes: notes.trim(),
      });
    } else {
      onSavePlaylist(target.playlist.id, {
        name: trimmedTitle,
        cover: trimmedCover,
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="neumorphic-popover w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl rounded-b-none sm:rounded-[22px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-3.5"
        role="dialog"
        aria-modal="true"
        aria-label={isTrack ? 'Edit song info' : 'Edit playlist info'}
        data-testid="metadata-editor-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-10 h-1 rounded-full bg-slate-400/60 mx-auto -mt-1 sm:hidden shrink-0"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#2A3444] truncate">
              {isTrack ? 'Edit Song Info' : 'Edit Playlist'}
            </h3>
            <p className="text-[11px] font-medium text-[#64748B] truncate">
              {isTrack
                ? 'Changes are remembered automatically'
                : 'Customize playlist name & album photo'}
            </p>
          </div>
          <button
            type="button"
            className="tactile-btn w-8 h-8 rounded-lg shrink-0"
            aria-label="Close editor"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {/* Album Photo Preview + Upload */}
          <div className="flex items-center gap-3 p-2.5 rounded-xl border border-white/30 bg-white/15">
            {isTrack ? (
              <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-white/70 shadow-sm bg-slate-200/40">
                <img
                  src={previewCover}
                  alt="Album cover preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <PlaylistCoverThumb
                playlist={target.playlist}
                overrideCover={sanitizeImageUrlInput(cover) || ''}
                className="w-16 h-16 rounded-xl"
              />
            )}
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload}
                />
                <button
                  type="button"
                  data-testid="metadata-upload-cover-btn"
                  disabled={isProcessingImage}
                  className="tactile-btn h-8 px-2.5 text-[11px] font-bold gap-1"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus size={13} />
                  <span>{isProcessingImage ? 'Loading…' : 'Upload Photo'}</span>
                </button>
                {cover && (
                  <button
                    type="button"
                    data-testid="metadata-remove-cover-btn"
                    className="tactile-btn h-8 px-2.5 text-[11px] font-bold text-rose-600 gap-1"
                    onClick={() => setCover('')}
                  >
                    <Trash2 size={12} />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
              <input
                type="url"
                aria-label="Album photo URL"
                placeholder="Or paste image URL (https://…)"
                className="debossed-input w-full h-8 text-[11px]"
                value={cover.startsWith('data:') ? '' : cover}
                onChange={(e) => {
                  setCover(e.target.value);
                  if (error) setError(null);
                }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="metaTitleInput" className="text-[11px] font-bold text-[#2A3444]">
              {isTrack ? 'Track Name' : 'Playlist Name'}
            </label>
            <input
              id="metaTitleInput"
              data-testid="metadata-title-input"
              type="text"
              maxLength={isTrack ? 120 : 64}
              className="debossed-input w-full h-9 text-xs"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
            />
          </div>

          {isTrack && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="metaArtistInput" className="text-[11px] font-bold text-[#2A3444]">
                    Artist Name
                  </label>
                  <input
                    id="metaArtistInput"
                    data-testid="metadata-artist-input"
                    type="text"
                    maxLength={120}
                    className="debossed-input w-full h-9 text-xs"
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="metaAlbumInput" className="text-[11px] font-bold text-[#2A3444]">
                    Album
                  </label>
                  <input
                    id="metaAlbumInput"
                    data-testid="metadata-album-input"
                    type="text"
                    maxLength={120}
                    className="debossed-input w-full h-9 text-xs"
                    value={collection}
                    onChange={(e) => setCollection(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="metaGenreInput" className="text-[11px] font-bold text-[#2A3444]">
                    Genre
                  </label>
                  <input
                    id="metaGenreInput"
                    data-testid="metadata-genre-input"
                    type="text"
                    placeholder="e.g. Pop, Lo-Fi"
                    maxLength={60}
                    className="debossed-input w-full h-9 text-xs"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="metaYearInput" className="text-[11px] font-bold text-[#2A3444]">
                    Year
                  </label>
                  <input
                    id="metaYearInput"
                    data-testid="metadata-year-input"
                    type="text"
                    placeholder="e.g. 2026"
                    maxLength={12}
                    className="debossed-input w-full h-9 text-xs"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="metaNotesInput" className="text-[11px] font-bold text-[#2A3444]">
                  Notes / Extra Info
                </label>
                <textarea
                  id="metaNotesInput"
                  data-testid="metadata-notes-input"
                  rows={2}
                  maxLength={300}
                  placeholder="Optional lyrics note, mood, or credits…"
                  className="debossed-input w-full py-2 text-xs resize-none"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </>
          )}

          {error && <span className="text-[11px] font-semibold text-rose-500">{error}</span>}

          <div className="flex items-center gap-2 pt-1">
            {isTrack && target.hasOverride && onResetTrack && (
              <button
                type="button"
                className="tactile-btn h-10 px-3 text-xs font-bold gap-1 shrink-0"
                onClick={() => {
                  onResetTrack(target.track);
                  onClose();
                }}
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              className="tactile-btn flex-1 h-10 text-xs font-bold"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="metadata-save-btn"
              className="tactile-btn is-active flex-1 h-10 text-xs font-bold gap-1.5"
            >
              <Save size={14} />
              <span>Save</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
