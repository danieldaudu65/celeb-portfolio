import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { FiChevronLeft, FiChevronRight, FiMaximize2 } from 'react-icons/fi';

const SPRING = { type: 'spring', stiffness: 260, damping: 32, mass: 0.9 };

/**
 * Drag / swipe carousel with arrows, dots and auto-play.
 * variant "feature" = big slides with captions over the image.
 */
export default function Carousel({ items, onOpen, variant = 'cards', autoPlay = 4500, label }) {
  const viewport = useRef(null);
  const track = useRef(null);
  const x = useMotionValue(0);
  const dragging = useRef(false);
  const [index, setIndex] = useState(0);
  const [metrics, setMetrics] = useState({ step: 0, visible: 1, maxX: 0 });
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();

  const measure = useCallback(() => {
    const vp = viewport.current;
    const first = track.current?.children[0];
    if (!vp || !first) return;
    const gap = parseFloat(getComputedStyle(track.current).columnGap || getComputedStyle(track.current).gap) || 0;
    const step = first.getBoundingClientRect().width + gap;
    const visible = Math.max(1, Math.round((vp.clientWidth + gap) / step));
    const maxX = Math.max(0, track.current.scrollWidth - vp.clientWidth);
    setMetrics({ step, visible, maxX });
  }, []);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (viewport.current) ro.observe(viewport.current);
    return () => ro.disconnect();
  }, [measure, items.length]);

  const lastIndex = Math.max(0, items.length - metrics.visible);
  const pages = lastIndex + 1;

  const goTo = useCallback((i) => {
    const next = Math.max(0, Math.min(lastIndex, i));
    setIndex(next);
  }, [lastIndex]);

  // Move the track whenever the index or size changes
  useEffect(() => {
    const target = -Math.min(index * metrics.step, metrics.maxX);
    const controls = animate(x, target, reduce ? { duration: 0 } : SPRING);
    return () => controls.stop();
  }, [index, metrics, x, reduce]);

  // Auto-play
  useEffect(() => {
    if (!autoPlay || paused || reduce || pages <= 1) return undefined;
    const t = setInterval(() => setIndex((i) => (i >= lastIndex ? 0 : i + 1)), autoPlay);
    return () => clearInterval(t);
  }, [autoPlay, paused, reduce, pages, lastIndex]);

  const onDragEnd = (_, info) => {
    const projected = -x.get() - info.velocity.x * 0.25;
    goTo(Math.round(projected / (metrics.step || 1)));
    setTimeout(() => { dragging.current = false; }, 0);
  };

  return (
    <div
      className={`carousel carousel-${variant}`}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div className="carousel-viewport" ref={viewport}>
        <motion.div
          ref={track}
          className="carousel-track"
          style={{ x }}
          drag={pages > 1 ? 'x' : false}
          dragConstraints={{ left: -metrics.maxX, right: 0 }}
          dragElastic={0.12}
          dragMomentum={false}
          onDragStart={() => { dragging.current = true; setPaused(true); }}
          onDragEnd={onDragEnd}
        >
          {items.map((it, i) => (
            <motion.figure
              key={it.id || i}
              className="slide"
              whileHover={{ y: -8 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              onClick={() => { if (!dragging.current) onOpen(items, i); }}
              onKeyDown={(e) => e.key === 'Enter' && onOpen(items, i)}
              tabIndex={0}
            >
              <div className="slide-img">
                <img src={it.image} alt={it.title || ''} draggable="false" loading={i < 6 ? 'eager' : 'lazy'} />
                <span className="slide-zoom" aria-hidden="true"><FiMaximize2 /></span>
              </div>
              {(it.title || it.description || it.section) && (
                <figcaption>
                  {it.section && <em>{it.section}</em>}
                  <strong>{it.title}</strong>
                  {it.description && <span>{it.description}</span>}
                </figcaption>
              )}
            </motion.figure>
          ))}
        </motion.div>
      </div>

      {pages > 1 && (
        <div className="carousel-controls">
          <motion.button whileTap={{ scale: 0.85 }} className="c-btn" aria-label="Previous" onClick={() => goTo(index - 1)} disabled={index === 0}>
            <FiChevronLeft />
          </motion.button>
          <div className="dots" role="tablist">
            {Array.from({ length: pages }).map((_, i) => (
              <button key={i} className="dot" aria-label={`Go to slide ${i + 1}`} aria-selected={i === index} onClick={() => goTo(i)}>
                {i === index && <motion.span layoutId={`dot-${label}`} className="dot-active" transition={SPRING} />}
              </button>
            ))}
          </div>
          <motion.button whileTap={{ scale: 0.85 }} className="c-btn" aria-label="Next" onClick={() => goTo(index + 1)} disabled={index >= lastIndex}>
            <FiChevronRight />
          </motion.button>
        </div>
      )}
    </div>
  );
}
