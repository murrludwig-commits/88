import { memo } from 'react';
import { WALLPAPERS, wallpaperCss } from '../os/themes';
import { useSettings } from '../stores/settings';
import { useNow } from '../os/hooks';

import { useFs, imageSrc } from '../stores/fs';
import type { Wallpaper as WP } from '../os/themes';

const CUSTOM: WP = { id: 'custom', name: 'Eigenes Foto', css: '', dark: true, unlock: { type: 'free' } };
export const currentWallpaper = (id: string) => (id === 'custom' ? CUSTOM : (WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0]));

export const Wallpaper = memo(function Wallpaper() {
  const id = useSettings((s) => s.wallpaper);
  const customId = useSettings((s) => s.customWallpaperFileId);
  const customSrc = useFs((f) => (id === 'custom' && customId ? imageSrc(f.nodes[customId]) : null));
  const hour = useNow(60_000).getHours();
  // A deleted custom photo falls back to the dynamic wallpaper
  const wp = id === 'custom' && !customSrc ? WALLPAPERS[0] : currentWallpaper(id);
  const background = wp.id === 'custom' ? `#111 center / cover no-repeat url("${customSrc}")` : wallpaperCss(wp, hour);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        key={wp.id}
        className={`absolute inset-[-5%] ${wp.animated ? 'wallpaper-animated' : ''}`}
        style={{ background, transition: 'background 1.5s ease' }}
      />
      {wp.id === 'kernel' && <div className="absolute inset-0 backdrop-blur-[60px]" />}
    </div>
  );
});
