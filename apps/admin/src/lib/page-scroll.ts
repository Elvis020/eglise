let activeLocks = 0;
let restorePage: (() => void) | undefined;

export function lockPageScroll(): () => void {
  if (activeLocks === 0) {
    const root = document.documentElement;
    const body = document.body;
    const gutter = window.innerWidth - root.clientWidth;
    const {
      scrollbarGutter,
      paddingInlineEnd,
      overflow: rootOverflow,
      overscrollBehavior: rootOverscroll
    } = root.style;
    const { overflow, overscrollBehavior } = body.style;

    if (gutter > 0) {
      if (CSS.supports('scrollbar-gutter: stable')) root.style.scrollbarGutter = 'stable';
      else root.style.paddingInlineEnd = `${gutter}px`;
    }

    root.style.overflow = 'hidden';
    root.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    restorePage = () => {
      root.style.overflow = rootOverflow;
      root.style.overscrollBehavior = rootOverscroll;
      body.style.overflow = overflow;
      body.style.overscrollBehavior = overscrollBehavior;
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
