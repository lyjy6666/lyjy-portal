import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    // 只测纯逻辑（core/ 下的模块不依赖 DOM）
    environment: 'node',
    include: [
      'src/features/toolbox/**/*.test.ts',
      'src/features/homework-pro/**/*.test.ts',
      // 纪念日的数据层：页面上的每个数字都从这里来，单独守一道
      'src/data/**/*.test.ts',
      // 免费音乐：歌词解析、歌曲匹配、参数校验都是纯逻辑
      'src/lib/music/**/*.test.ts',
      'src/features/music/**/*.test.ts',
    ],
    reporters: 'default',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
