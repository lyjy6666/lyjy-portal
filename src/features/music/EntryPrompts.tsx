'use client';

/**
 * 一进页面要问的两句话：
 * 1. 手机上先问「要不要全屏」—— 浏览器规定全屏必须由用户点一下才能进，所以只能这样问；
 * 2. 没登录的话再问「请先登录后使用」，把登录的好处（收藏、歌单跟着账号同步）一条一条说明白。电脑上没有第一句，这一句直接弹。
 *
 * 两句都等全站那张提醒（比如周年弹窗）关掉以后再问，不几张叠在一起；
 * 点过「暂不」的，一个星期之内不再问（设置里随时能全屏；收藏页、「我的」页里也有去登录的入口）。
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CloudUpload, Heart, Maximize, RefreshCw, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import BottomSheet from './BottomSheet';
import { enterFullscreen, exitFullscreen, isFullscreen, onFullscreenChange, rememberFullscreenLater, shouldAskFullscreen } from './fullscreen';

/** 上次点「先不登录」的时间 */
export const LOGIN_LATER_KEY = 'lyjy_music_login_later';
const ASK_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldAskLogin(): boolean {
  try {
    return Date.now() - (Number(window.localStorage.getItem(LOGIN_LATER_KEY) ?? 0) || 0) >= ASK_AGAIN_MS;
  } catch {
    return true;
  }
}

export function rememberLoginLater(): void {
  try {
    window.localStorage.setItem(LOGIN_LATER_KEY, String(Date.now()));
  } catch {
    /* 存不下就算了：下次进来再问一次 */
  }
}

/* ================================================================ 现在是不是全屏 */

/** 跟着浏览器的全屏变化走（「我的」页里的开关用它） */
export function useFullscreenState(): boolean {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(isFullscreen());
    sync();
    return onFullscreenChange(sync);
  }, []);
  return full;
}

export { enterFullscreen, exitFullscreen };

/* ================================================================ 第一句：要不要全屏 */

function FullscreenPrompt({ open, onDone }: { open: boolean; onDone: () => void }) {
  // 已经是全屏了（比如用户从别处进的）就当作问过了
  useEffect(() => onFullscreenChange(() => {
    if (isFullscreen()) onDone();
  }), [onDone]);

  const later = () => {
    rememberFullscreenLater();
    onDone();
  };
  const enter = async () => {
    onDone();
    if (!(await enterFullscreen())) toast.error('没能全屏，可以在浏览器的菜单里手动点「全屏」');
  };

  return (
    <BottomSheet open={open} title="全屏浏览" onClose={later} head={<></>}>
      <div className="cl-music-fs">
        <span className="cl-music-fs-icon" aria-hidden>
          <Maximize size={30} />
        </span>
        <h3 className="cl-music-fs-title">全屏看更舒服</h3>
        <p className="cl-music-fs-text">全屏以后没有地址栏和按钮，整块屏幕都是音乐。想退出时按手机的返回键，或者从屏幕边上滑一下。</p>
        <button type="button" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block cl-music-fs-go" onClick={() => void enter()}>
          <Maximize size={17} aria-hidden /> 全屏打开
        </button>
        <button type="button" className="cl-music-fs-later" onClick={later}>
          暂不用
        </button>
      </div>
    </BottomSheet>
  );
}

/* ================================================================ 第二句：请先登录后使用 */

/** 登录的好处，一条一行：图标 + 一句要点 + 一句说明。核心就是「同步」 */
const BENEFITS = [
  {
    icon: Heart,
    title: '收藏和歌单跟着账号走',
    text: '登录后，你收藏的歌、建的歌单会同步到云端，存在你的账号里。',
  },
  {
    icon: RefreshCw,
    title: '换手机、换电脑，自动同步',
    text: '在别的设备上登录同一个账号，收藏和歌单都在，不用重新找一遍。',
  },
  {
    icon: Smartphone,
    title: '现在这台设备上的也带过去',
    text: '没登录时收藏的歌，登录后会自动并进你的账号，一首都不会丢。',
  },
];

/** 两个键：「去登录」「先不登录」。电脑上左右排；手机上上下排，钉在面板最底下 */
function LoginActions({ loginHref, onLater, sheet }: { loginHref: string; onLater: () => void; sheet: boolean }) {
  return (
    <div className="cl-music-loginprompt-actions">
      <Link href={loginHref} className="cl-acc-btn cl-acc-btn--primary cl-music-loginprompt-go">
        去登录
      </Link>
      {sheet ? (
        <button type="button" className="cl-music-loginprompt-later" onClick={onLater}>
          先不登录
        </button>
      ) : (
        <button type="button" className="cl-acc-btn" onClick={onLater}>
          先不登录
        </button>
      )}
    </div>
  );
}

function LoginPromptBody({ loginHref, onLater, sheet, actions }: {
  loginHref: string;
  onLater: () => void;
  sheet: boolean;
  /** 两个键（电脑上放在内容末尾；手机上钉在面板底下，由外面传进来） */
  actions: ReactNode;
}) {
  return (
    <div className={`cl-music-loginprompt${sheet ? ' cl-music-loginprompt--sheet' : ''}`}>
      {!sheet ? (
        <button type="button" className="cl-music-iconbtn cl-music-loginprompt-x" aria-label="关闭" title="关闭" onClick={onLater}>
          <X size={16} />
        </button>
      ) : null}
      <span className="cl-music-loginprompt-icon" aria-hidden>
        <CloudUpload size={30} />
      </span>
      <h2 className="cl-music-loginprompt-title">请先登录后使用</h2>
      <p className="cl-music-loginprompt-lede">
        登录最大的好处是<b>同步</b>：
      </p>
      <ul className="cl-music-loginprompt-list">
        {BENEFITS.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <span className="cl-music-loginprompt-li-icon" aria-hidden>
              <Icon size={18} />
            </span>
            <span className="cl-music-loginprompt-li-text">
              <strong>{title}</strong>
              <span>{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="cl-music-loginprompt-note">
        不登录也能听歌，只是收藏和歌单只留在当前这个浏览器里——清了缓存、换了设备就没了。
      </p>
      {actions}
    </div>
  );
}

/* ================================================================ 先后顺序 */

export default function EntryPrompts({ phone, loggedIn, loginHref }: {
  phone: boolean;
  /** null 是登录状态还没查出来 */
  loggedIn: boolean | null;
  loginHref: string;
}) {
  const [step, setStep] = useState<'wait' | 'fullscreen' | 'login' | 'done'>('wait');
  const loggedInRef = useRef(loggedIn);
  loggedInRef.current = loggedIn;
  const stepRef = useRef(step);
  stepRef.current = step;

  // 进页面一小会儿以后开始问。手机那个判断是挂载后才知道的（第一次渲染先按电脑算），所以这个会跑两遍：
  // 后一遍把前一遍的计时取消掉，用对的那个重来。开始问过一次以后就不再重来（比如把窗口拉宽拉窄）
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let tries = 0;
    const run = () => {
      if (cancelled) return;
      // 全站那张提醒（比如周年弹窗）还开着、或者登录状态还没查出来：等一等再问（各最多等 45 / 20 秒）
      const otherDialog = Array.from(document.querySelectorAll('[role="dialog"]')).some((el) => !el.closest('[data-cl-music]'));
      const unknown = loggedInRef.current === null;
      if ((otherDialog && tries < 90) || (unknown && tries < 40)) {
        tries += 1;
        timer = window.setTimeout(run, 500);
        return;
      }
      timer = window.setTimeout(() => {
        if (cancelled || stepRef.current !== 'wait') return;
        if (phone && shouldAskFullscreen()) setStep('fullscreen');
        else if (loggedInRef.current === false && shouldAskLogin()) setStep('login');
        else setStep('done');
      }, 800);
    };
    timer = window.setTimeout(run, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phone]);

  /** 第一句问完了（或者本来就没有第一句）：看要不要问第二句 */
  const afterFullscreen = useCallback(() => {
    if (loggedInRef.current === false && shouldAskLogin()) setStep('login');
    else setStep('done');
  }, []);

  // 问着问着用户在别的标签页登录了：这句就不用问了
  useEffect(() => {
    if (step === 'login' && loggedIn) setStep('done');
  }, [loggedIn, step]);

  const later = () => {
    rememberLoginLater();
    setStep('done');
  };

  return (
    <>
      <FullscreenPrompt open={step === 'fullscreen'} onDone={afterFullscreen} />
      {step === 'login' && loggedIn === false ? (
        phone ? (
          <BottomSheet
            open
            title="请先登录后使用"
            onClose={later}
            head={<></>}
            foot={<LoginActions loginHref={loginHref} onLater={later} sheet />}
          >
            <LoginPromptBody loginHref={loginHref} onLater={later} sheet actions={null} />
          </BottomSheet>
        ) : (
          <LoginDialog
            loginHref={loginHref}
            onLater={later}
          />
        )
      ) : null}
    </>
  );
}

/** 电脑上的那张居中的卡片 */
function LoginDialog({ loginHref, onLater }: { loginHref: string; onLater: () => void }) {
  const cardRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onLaterRef = useRef(onLater);
  onLaterRef.current = onLater;

  // 锁住页面滚动、焦点放到卡片上、Esc 关掉；关掉后焦点回到原来的地方
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    openerRef.current = document.activeElement as HTMLElement | null;
    cardRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onLaterRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      openerRef.current?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="cl-music-loginprompt-scrim" onClick={onLater}>
      <section
        className="cl-music-loginprompt-card"
        role="dialog"
        aria-modal="true"
        aria-label="请先登录后使用"
        tabIndex={-1}
        ref={cardRef}
        onClick={(event) => event.stopPropagation()}
      >
        <LoginPromptBody
          loginHref={loginHref}
          onLater={onLater}
          sheet={false}
          actions={<LoginActions loginHref={loginHref} onLater={onLater} sheet={false} />}
        />
      </section>
    </div>
  );
}
