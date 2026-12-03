import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export function startStory(story) {
  const desktopMotion = new AbortController();
  const { signal } = desktopMotion;
  const hero = story.querySelector('.launch-hero');
  const world = hero.querySelector('.launch-world');
  const lenis = new Lenis({ eventsTarget: story, autoRaf: true, syncTouch: false, stopInertiaOnNavigate: true });
  const onScroll = () => ScrollTrigger.update();
  lenis.on('scroll', onScroll);
  const resetTilt = () => {
    world.style.removeProperty('--launch-rx');
    world.style.removeProperty('--launch-ry');
  };
  hero.addEventListener('pointermove', (event) => {
    const bounds = hero.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - .5;
    const y = (event.clientY - bounds.top) / bounds.height - .5;
    world.style.setProperty('--launch-rx', 8 - y * 13 + 'deg');
    world.style.setProperty('--launch-ry', -13 + x * 16 + 'deg');
  }, { signal, passive: true });
  hero.addEventListener('pointerleave', resetTilt, { signal });

  const context = gsap.context(() => {
    for (const scene of story.querySelectorAll('.launch-scene')) {
      const select = (selector) => scene.querySelector(selector);
      const all = (selector) => scene.querySelectorAll(selector);
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: scene,
          pin: true,
          start: 'top top',
          end: '+=42%',
          scrub: .36,
          anticipatePin: 1,
        },
      });

      if (scene === hero) {
        timeline.to(select('.launch-sheet-back'), { x: -22, y: 21, rotate: -3 }, 0)
          .to(select('.launch-sheet-middle'), { x: -10, y: 14, rotate: -2 }, 0)
          .to(select('.launch-float'), { x: -18, y: -7 }, 0);
      } else if (scene.id === 'story-extract') {
        timeline.from(all('.launch-fields div'), { y: -24, opacity: .3, stagger: .16 }, .1)
          .from(all('mark'), { opacity: .55, stagger: .12 }, 0);
      } else if (scene.id === 'story-verify') {
        timeline.from(all('mark'), { opacity: .48, stagger: .13 }, 0)
          .from(select('.launch-pass'), { y: -14, opacity: .3 }, .25)
          .fromTo(select('.launch-fail'), { x: -15, opacity: .35 }, { x: 0, opacity: 1 }, .48)
          .to(select('.launch-fake-chip'), { scale: .91, x: 1, opacity: .72 }, .63);
      } else if (scene.id === 'story-challenge') {
        const height = () => select('.launch-scan-card').clientHeight;
        for (const [index, beam] of [...all('.launch-beam')].entries()) {
          const start = index * .16;
          timeline.fromTo(beam, { y: 5, opacity: 0 }, { y: height, opacity: .9, duration: .55 }, start)
            .to(beam, { opacity: 0, duration: .12 }, start + .55);
        }
        timeline.from(select('.launch-hold'), { rotation: 4, x: 9, opacity: .35 }, .45)
          .from(select('.launch-clean-note'), { opacity: .55 }, .62);
      } else {
        gsap.set(select('.launch-receipt'), { rotationY: 180 });
        timeline.to(select('.launch-flip'), { rotationY: 180, duration: .64 }, .08);
        for (const value of all('[data-count]')) {
          const count = { value: 0 };
          const finalValue = Number(value.dataset.count);
          timeline.to(count, {
            value: finalValue, duration: .46,
            onUpdate: () => { value.textContent = Math.round(count.value) + value.dataset.suffix; },
          }, .26);
        }
      }
    }
  }, story);
  story.dataset.motion = 'on';
  ScrollTrigger.refresh();
  return () => {
    desktopMotion.abort();
    resetTilt();
    context.revert();
    lenis.destroy();
    delete story.dataset.motion;
    for (const value of story.querySelectorAll('[data-count]')) value.textContent = value.dataset.count + value.dataset.suffix;
    ScrollTrigger.refresh();
  };
}
