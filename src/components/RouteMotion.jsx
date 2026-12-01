import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/** Subtle, reusable entrance + scroll reveals for authenticated app routes. */
export default function RouteMotion({ children }) {
  const rootRef = useRef(null);
  const location = useLocation();

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const ctx = gsap.context(() => {
      const pageItems = Array.from(root.children);
      gsap.fromTo(pageItems,
        { autoAlpha: 0, y: 18 },
        { autoAlpha: 1, y: 0, duration: 0.65, stagger: 0.09, ease: 'power2.out', clearProps: 'all' }
      );

      const revealItems = root.querySelectorAll('[data-reveal], .helio-card');
      revealItems.forEach((element) => {
        gsap.fromTo(element,
          { autoAlpha: 0, y: 24 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: element,
              scroller: root.closest('.motion-scroll-container') || window,
              start: 'top 88%',
              once: true,
            },
          }
        );
      });
    }, root);

    return () => ctx.revert();
  }, [location.pathname]);

  return <div ref={rootRef} className="motion-content">{children}</div>;
}
