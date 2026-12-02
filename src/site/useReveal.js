import { useEffect } from 'react';

// Fades elements with the "reveal" class in as they scroll into view.
export default function useReveal(dep) {
  useEffect(() => {
    if (!dep) return undefined;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        io.unobserve(en.target);
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('.reveal:not(.in)').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [dep]);
}
