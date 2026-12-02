import { motion, useReducedMotion } from 'framer-motion';

/** Endless scrolling strip of logos */
export default function Marquee({ items, title, speed = 35 }) {
  const reduce = useReducedMotion();
  if (!items.length) return null;
  const row = [...items, ...items];
  return (
    <section className="marquee-band" aria-label={title}>
      <p className="marquee-title">{title}</p>
      <div className="marquee">
        <motion.div
          className="marquee-track"
          animate={reduce ? undefined : { x: ['0%', '-50%'] }}
          transition={{ duration: speed, ease: 'linear', repeat: Infinity }}
        >
          {row.map((it, i) => (
            <div className="marquee-item" key={i} aria-hidden={i >= items.length}>
              <img src={it.image} alt={i < items.length ? it.title : ''} loading="lazy" draggable="false" />
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
