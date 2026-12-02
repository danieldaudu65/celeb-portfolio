// Shared animation helpers built on Framer Motion
import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useInView, useMotionValue, useSpring, useTransform } from 'framer-motion';

export const spring = { type: 'spring', stiffness: 120, damping: 18, mass: 0.8 };
export const softSpring = { type: 'spring', stiffness: 70, damping: 16 };

/** Fade + rise when scrolled into view */
export const fadeUp = {
  hidden: { opacity: 0, y: 40 },
  show: { opacity: 1, y: 0, transition: spring },
};

/** Parent that reveals its children one after another */
export const stagger = (gap = 0.08, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
});

export function Reveal({ children, as = 'div', delay = 0, y = 40, className, ...rest }) {
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ ...spring, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Letters bounce in one by one */
export function SplitText({ text, className, delay = 0 }) {
  const words = String(text || '').split(' ');
  return (
    <motion.span className={className} initial="hidden" animate="show" variants={stagger(0.035, delay)} aria-label={text}>
      {words.map((word, wi) => [
        wi > 0 ? ' ' : null,
        <span key={wi} className="split-word" aria-hidden="true">
          {[...word].map((ch, ci) => (
            <motion.span
              key={ci}
              className="split-char"
              variants={{
                hidden: { opacity: 0, y: '0.8em', rotate: 8 },
                show: { opacity: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 18 } },
              }}
            >
              {ch}
            </motion.span>
          ))}
        </span>,
      ])}
    </motion.span>
  );
}

/** Types out each phrase, deletes it, then moves to the next */
export function Typewriter({ words, typeSpeed = 70, deleteSpeed = 40, pause = 1600 }) {
  const key = (words || []).filter(Boolean).join('\u0000');
  const list = useMemo(() => (key ? key.split('\u0000') : []), [key]);
  const [i, setI] = useState(0);
  const [text, setText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!list.length) return undefined;
    const word = list[i % list.length];
    let t;
    if (!deleting && text === word) t = setTimeout(() => setDeleting(true), pause);
    else if (deleting && text === '') { setDeleting(false); setI((n) => n + 1); }
    else {
      t = setTimeout(() => {
        setText(deleting ? word.slice(0, text.length - 1) : word.slice(0, text.length + 1));
      }, deleting ? deleteSpeed : typeSpeed);
    }
    return () => clearTimeout(t);
  }, [text, deleting, i, list, typeSpeed, deleteSpeed, pause]);

  return (
    <span className="typewriter" aria-label={list.join(', ')}>
      <span aria-hidden="true">{text}</span>
      <span className="caret" aria-hidden="true" />
    </span>
  );
}

/** Counts up from 0 when it scrolls into view */
export function CountUp({ value, suffix = '', duration = 1.8 }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  useEffect(() => {
    if (!inView || !ref.current) return undefined;
    const node = ref.current;
    const controls = animate(0, Number(value) || 0, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { node.textContent = `${Math.round(v)}${suffix}`; },
    });
    return () => controls.stop();
  }, [inView, value, suffix, duration]);
  return <span ref={ref}>0{suffix}</span>;
}

/** Card that tilts in 3D toward the mouse (desktop only) */
export function TiltCard({ children, className, max = 8, ...rest }) {
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const sx = useSpring(rx, { stiffness: 200, damping: 18 });
  const sy = useSpring(ry, { stiffness: 200, damping: 18 });
  const glareX = useTransform(sy, [-max, max], ['0%', '100%']);

  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    rx.set(-py * max * 2);
    ry.set(px * max * 2);
  };
  const reset = () => { rx.set(0); ry.set(0); };

  return (
    <motion.div
      className={className}
      style={{ rotateX: sx, rotateY: sy, transformPerspective: 900, '--glare-x': glareX }}
      onPointerMove={onMove}
      onPointerLeave={reset}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Button that is gently pulled toward the cursor */
export function Magnetic({ children, strength = 0.3, className, ...rest }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 220, damping: 14 });
  const sy = useSpring(y, { stiffness: 220, damping: 14 });
  return (
    <motion.span
      className={`magnetic ${className || ''}`}
      style={{ x: sx, y: sy }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * strength);
        y.set((e.clientY - r.top - r.height / 2) * strength);
      }}
      onPointerLeave={() => { x.set(0); y.set(0); }}
      {...rest}
    >
      {children}
    </motion.span>
  );
}
