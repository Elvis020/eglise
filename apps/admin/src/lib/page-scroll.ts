let activeLocks = 0;
let restorePage: (() => void) | undefined;

export function lockPageScroll(): () => void {
  if (activeLocks === 0) {
    const root = document.documentElement;
    const body = document.body;
    const gutter = window.innerWidth - root.clientWidth;
    const { scrollbarGutter, paddingInlineEnd } = root.style;
    const { overflow } = body.style;

    if (gutter > 0) {
      if (CSS.supports('scrollbar-gutter: stable')) root.style.scrollbarGutter = 'stable';
      else root.style.paddingInlineEnd = `${gutter}px`;
    }

    body.style.overflow = 'hidden';
    restorePage = () => {
      body.style.overflow = overflow;
      root.style.scrollbarGutter = scrollbarGutter;
      root.style.paddingInlineEnd = paddingInlineEnd;
    };
  }

  activeLocks += 1;
  let released = false;

  return () => {
    if (released) return;

    released = true;
    activeLocks -= 1;
    if (activeLocks === 0) {
      restorePage?.();
      restorePage = undefined;
    }
  };
}
