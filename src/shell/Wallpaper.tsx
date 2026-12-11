import { memo } from 'react';
import { WALLPAPERS, wallpaperCss } from '../os/themes';
import { useSettings } from '../stores/settings';
import { useNow } from '../os/hooks';

export const currentWallpaper = (id: string) => WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];

export const Wallpaper = memo(function Wallpaper() {
  const id = useSettings((s) => s.wallpaper);
  const hour = useNow(60_000).getHours();
  const wp = currentWallpaper(id);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        key={wp.id}
        className={`absolute inset-[-5%] ${wp.animated ? 'wallpaper-animated' : ''}`}
        style={{ background: wallpaperCss(wp, hour), transition: 'background 1.5s ease' }}
      />
      {wp.id === 'kernel' && <div className="absolute inset-0 backdrop-blur-[60px]" />}
    </div>
  );
});
