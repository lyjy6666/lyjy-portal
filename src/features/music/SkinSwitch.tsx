'use client';

/**
 * 皮肤切换：天光（浅）/ 曜石（深）。
 * 电脑上在标题栏右边（两个小按钮）；手机上在「我的」页的设置里（两个带字的大按钮）。
 */
import type { CSSProperties } from 'react';
import { Gem, Sun } from 'lucide-react';
import { SKINS, SKIN_LABELS, type MusicSkin } from './skin';

export default function SkinSwitch({ skin, onChange }: { skin: MusicSkin; onChange: (skin: MusicSkin) => void }) {
  const index = Math.max(0, SKINS.indexOf(skin));
  return (
    <div className="cl-acc-seg cl-music-skin" style={{ '--seg-count': SKINS.length } as CSSProperties} role="group" aria-label="皮肤">
      <span className="cl-acc-seg-thumb" style={{ transform: `translateX(${index * 100}%)` }} aria-hidden />
      {SKINS.map((id) => (
        <button
          key={id}
          type="button"
          className="cl-acc-seg-btn"
          data-active={skin === id}
          aria-pressed={skin === id}
          title={id === 'clear' ? '天光：浅色的澄澈玻璃' : '曜石：曜石深黑 + 银月冷白 + 电光紫罗兰'}
          onClick={() => onChange(id)}
        >
          {id === 'clear' ? <Sun size={13} aria-hidden /> : <Gem size={13} aria-hidden />}
          <span>{SKIN_LABELS[id]}</span>
        </button>
      ))}
    </div>
  );
}
