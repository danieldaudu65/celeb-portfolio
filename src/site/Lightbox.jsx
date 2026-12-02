import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FiChevronLeft, FiChevronRight, FiX } from 'react-icons/fi';

const slide = {
  enter: (dir) => ({ x: dir > 0 ? 120 : -120, opacity: 0, scale: 0.96 }),
  center: { x: 0, opacity: 1, scale: 1 },
  exit: (dir) => ({ x: dir > 0 ? -120 : 120, opacity: 0, scale: 0.96 }),
};

/** Full-screen image viewer: swipe, arrow keys, or buttons */
export default function Lightbox({ items, index: start, onClose }) {
  const [[index, dir], setState] = useState([start, 0]);
  const closeRef = useRef(null);
  const item = items[index];
  const multi = items.length > 1;
  const step = (d) => setState(([i]) => [(i + d + items.length) % items.length, d]);

  useEffect(() => {
    closeRef.current?.focus();
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.button ref={closeRef} whileHover={{ rotate: 90 }} className="lb-close" aria-label="Close" onClick={onClose}><FiX /></motion.button>
      {multi && <button className="lb-nav lb-prev" aria-label="Previous" onClick={() => step(-1)}><FiChevronLeft /></button>}

      <div className="lb-stage" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.figure
            key={index}
            custom={dir}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            drag={multi ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.5}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 || info.velocity.x < -500) step(1);
              else if (info.offset.x > 80 || info.velocity.x > 500) step(-1);
            }}
          >
            <img src={item.image} alt={item.title || ''} draggable="false" />
            <figcaption>
              <strong>{item.title}</strong>
              {item.description && <span>{item.description}</span>}
              {multi && <small>{index + 1} / {items.length}</small>}
            </figcaption>
          </motion.figure>
        </AnimatePresence>
      </div>

      {multi && <button className="lb-nav lb-next" aria-label="Next" onClick={() => step(1)}><FiChevronRight /></button>}
    </motion.div>
  );
}
