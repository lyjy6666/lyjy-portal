/**
 * 「是手机」的判断，页面（useIsPhone）、样式（music.css 里的媒体查询）、皮肤启动脚本（skin.ts）共用这一条：
 * 竖着的手机（宽不到 640px），或者手机横过来（不到 480px 高、而且是触屏）。电脑上把窗口拉矮不算。
 * 这里不放任何依赖，服务器和浏览器两边都能引用。
 */
export const PHONE_RULE = "(max-width: 639px), (max-height: 480px) and (pointer: coarse)";
