'use client';

import { useSkin } from '../../skins/skin';

/**
 * 当前是不是 ④ 澄澈玻璃。
 *
 * 这套皮肤有几处是换了结构，而不只是换颜色（主角卡、带滑块的导航、工具块…）。
 * 这些零件只有它才渲染：另外三套皮肤的页面结构一个字都不变。
 */
export function useClearSkin(): boolean {
  return useSkin().skin === 'clear';
}
