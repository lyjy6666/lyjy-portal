'use client';

import { useMemo } from 'react';
import { Play } from 'lucide-react';
import { usePro } from '../../hooks/ProContext';
import { formatRelative, localDayKey, todayKey } from '../../core/date';
import { dailyLoad } from '../../core/stats';

/** 完成于几点：今天的只写时刻，更早的带上日期 */
export function doneLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}

/**
 * ④ 澄澈玻璃 · 主角卡的右半边。
 *
 * 全页只有一个主角数字：今天还剩几项到期。下面是今天的进度，
 * 再下面是「接下来先做哪一项」，点标题看详情，点按钮直接开始专注。
 */
export function ClearToday() {
  const { tasks, stats, settings, setFocusTaskId, setDetailId } = usePro();
  const today = todayKey();

  const dueToday = useMemo(
    () => tasks.filter((t) => t.dueDate && localDayKey(t.dueDate) === today),
    [tasks, today],
  );
  const doneToday = dueToday.filter((t) => t.completed).length;
  const load = dailyLoad(tasks, today, settings.dailyLimitMin);

  // 接下来做哪项：先补逾期的（越早欠的越先补），再做到期最近的，没写截止时间的排最后
  const next = useMemo(() => {
    const rank = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.POSITIVE_INFINITY);
    return tasks
      .filter((t) => !t.completed)
      .sort((a, b) => rank(a.dueDate) - rank(b.dueDate) || a.createdAt.localeCompare(b.createdAt))[0];
  }, [tasks]);
  const nextDue = next?.dueDate ? formatRelative(next.dueDate) : null;

  return (
    <aside className="cl-today" aria-label="今天">
      <p className="cl-today-label">今天到期</p>
      <div className="cl-today-num">
        <b>{stats.dueToday}</b>
        <span>项</span>
        {stats.overdue > 0 && <em className="cl-today-late">另有 {stats.overdue} 项逾期</em>}
      </div>

      <div className="cl-today-progress">
        <span
          className="cl-today-bar"
          role="img"
          aria-label={`今日预计负担 ${load.minutes} / ${settings.dailyLimitMin} 分钟`}
        >
          <i data-over={load.over} style={{ width: `${Math.min(100, load.ratio * 100)}%` }} />
        </span>
        <span className="cl-today-note hw-num">
          {dueToday.length ? `今天完成 ${doneToday} / ${dueToday.length}` : '今天没有要交的作业'}
          {' · '}预计 {load.minutes} 分钟
        </span>
      </div>

      {next ? (
        <div className="cl-next">
          <div className="cl-next-head">
            <span>接下来 · 第一优先</span>
            {nextDue && (
              <time className={`hw-num${nextDue.urgent ? ' hw-overdue' : ''}`}>{nextDue.text}</time>
            )}
          </div>
          <button type="button" className="cl-next-task" onClick={() => setDetailId(next.id)} title="查看详情">
            {next.text}
          </button>
          <button type="button" className="hw-btn cl-next-go" onClick={() => setFocusTaskId(next.id)}>
            <Play size={12} aria-hidden="true" /> 开始专注
          </button>
        </div>
      ) : (
        <div className="cl-next cl-next-empty">
          {tasks.length ? '都做完了，休息一下吧。' : '还没有作业，在左边记下第一条。'}
        </div>
      )}
    </aside>
  );
}
