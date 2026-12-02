import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence, MotionConfig, motion, useMotionValueEvent, useScroll, useSpring, useTransform,
} from 'framer-motion';
import {
  FiArrowRight, FiArrowUp, FiArrowUpRight, FiAward, FiBookOpen, FiBriefcase, FiChevronDown,
  FiLayers, FiMail, FiMapPin, FiMenu, FiPenTool, FiPhone, FiStar, FiX,
} from 'react-icons/fi';
import { FaBehance, FaDribbble, FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaWhatsapp } from 'react-icons/fa';
import { FaXTwitter } from 'react-icons/fa6';
import { getContent } from '../lib/api.js';
import Lightbox from './Lightbox.jsx';
import Carousel from './components/Carousel.jsx';
import Marquee from './components/Marquee.jsx';
import {
  CountUp, Magnetic, Reveal, SplitText, TiltCard, Typewriter, fadeUp, spring, stagger,
} from './components/motion.jsx';
import './site.css';

const digits = (s) => String(s || '').replace(/[^\d+]/g, '');
const pad = (n) => String(n).padStart(2, '0');
const whatsapp = (phone) => `https://wa.me/${digits(phone).replace('+', '')}`;

const SOCIAL_ICONS = [
  [/insta/i, FaInstagram], [/linked/i, FaLinkedinIn], [/behance/i, FaBehance], [/dribbble/i, FaDribbble],
  [/face/i, FaFacebookF], [/tiktok/i, FaTiktok], [/twitter|^x$/i, FaXTwitter], [/whats/i, FaWhatsapp],
];
const iconFor = (label) => (SOCIAL_ICONS.find(([re]) => re.test(label || '')) || [null, FiArrowUpRight])[1];

const NAV = [['about', 'About'], ['cv', 'CV'], ['work', 'Work'], ['contact', 'Contact']];

/* ---------------- Top bar ---------------- */
function Topbar({ name, phone }) {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('');
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });

  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setHidden(y > prev && y > 300 && !open);
    setScrolled(y > 40);
  });

  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    NAV.forEach(([id]) => { const n = document.getElementById(id); if (n) io.observe(n); });
    return () => io.disconnect();
  }, []);

  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; }, [open]);

  return (
    <>
      <motion.div className="scroll-progress" style={{ scaleX: progress }} />
      <motion.header
        className={`topbar${scrolled ? ' scrolled' : ''}`}
        animate={{ y: hidden ? '-110%' : '0%' }}
        transition={{ type: 'spring', stiffness: 260, damping: 30 }}
      >
        <a href="#home" className="brand">
          <motion.span className="brand-mark" whileHover={{ rotate: 90, scale: 1.15 }} transition={spring} />
          {name}
        </a>
        <nav className="nav">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} className={active === id ? 'active' : ''}>
              {label}
              {active === id && <motion.span layoutId="nav-underline" className="nav-underline" transition={spring} />}
            </a>
          ))}
          {phone && (
            <Magnetic>
              <a className="nav-cta" href={whatsapp(phone)} target="_blank" rel="noopener noreferrer"><FaWhatsapp /> Hire me</a>
            </Magnetic>
          )}
        </nav>
        <motion.button whileTap={{ scale: 0.85 }} className="menu-btn" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={open ? 'x' : 'm'} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.18 }}>
              {open ? <FiX /> : <FiMenu />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.nav
            className="mobile-menu"
            initial={{ clipPath: 'circle(0% at calc(100% - 40px) 30px)' }}
            animate={{ clipPath: 'circle(150% at calc(100% - 40px) 30px)' }}
            exit={{ clipPath: 'circle(0% at calc(100% - 40px) 30px)' }}
            transition={{ type: 'spring', stiffness: 60, damping: 16 }}
          >
            <motion.ul initial="hidden" animate="show" variants={stagger(0.07, 0.15)}>
              {NAV.map(([id, label], i) => (
                <motion.li key={id} variants={{ hidden: { opacity: 0, x: 60 }, show: { opacity: 1, x: 0, transition: spring } }}>
                  <a href={`#${id}`} onClick={() => setOpen(false)}><span>{pad(i + 1)}</span>{label}</a>
                </motion.li>
              ))}
            </motion.ul>
            {phone && (
              <motion.a className="btn" href={whatsapp(phone)} target="_blank" rel="noopener noreferrer"
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.5 } }}>
                <FaWhatsapp /> Chat on WhatsApp
              </motion.a>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
}

/* ---------------- Cover / hero ---------------- */
function Cover({ profile }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const photoY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const textY = useTransform(scrollYProgress, [0, 1], ['0%', '35%']);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const roles = profile.roles?.length ? profile.roles : [profile.title];

  return (
    <section className="cover cream" id="home" ref={ref}>
      <motion.div className="cover-square" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...spring, delay: 0.1 }} />
      <motion.div className="blob blob-1" animate={{ x: [0, 30, -10, 0], y: [0, -20, 15, 0], scale: [1, 1.1, 0.95, 1] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div className="blob blob-2" animate={{ x: [0, -25, 10, 0], y: [0, 25, -10, 0] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />

      <motion.div className="cover-text" style={{ y: textY, opacity: fade }}>
        <motion.p className="eyebrow" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.2 }}>
          <FiStar /> {profile.tagline}
        </motion.p>
        <h1><SplitText text={profile.name} delay={0.3} /></h1>
        <motion.p className="cover-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          I’m a <Typewriter words={roles} />
        </motion.p>
        {profile.location && (
          <motion.p className="cover-loc" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>
            <FiMapPin /> Based in {profile.location}
          </motion.p>
        )}
        <motion.div className="cta-row" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 1.2 }}>
          <Magnetic><a href="#work" className="btn">View my work <FiArrowRight /></a></Magnetic>
          <Magnetic><a href="#contact" className="btn ghost">Let’s talk</a></Magnetic>
        </motion.div>
      </motion.div>

      {profile.coverPhoto && (
        <motion.div className="cover-photo-wrap" style={{ y: photoY }}>
          <motion.img
            className="cover-photo"
            src={profile.coverPhoto}
            alt={`Portrait of ${profile.name}`}
            initial={{ opacity: 0, y: 120, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 60, damping: 14, delay: 0.4 }}
          />
          <motion.div className="float-badge badge-1" initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}
            transition={{ scale: { ...spring, delay: 1.4 }, opacity: { delay: 1.4 }, y: { duration: 4, repeat: Infinity, ease: 'easeInOut', delay: 2 } }}>
            <FiPenTool /> Brand Identity
          </motion.div>
          <motion.div className="float-badge badge-2" initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1, y: [0, 10, 0] }}
            transition={{ scale: { ...spring, delay: 1.6 }, opacity: { delay: 1.6 }, y: { duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 2 } }}>
            <FiLayers /> Print &amp; Flyers
          </motion.div>
        </motion.div>
      )}

      <motion.a href="#about" className="scroll-cue" aria-label="Scroll down" animate={{ y: [0, 10, 0] }} transition={{ duration: 1.8, repeat: Infinity }}>
        <FiChevronDown />
      </motion.a>
    </section>
  );
}

/* ---------------- About ---------------- */
function About({ profile, stats }) {
  return (
    <section className="about" id="about">
      <div className="about-text cream">
        <Reveal className="square sm" />
        <Reveal as="h2">{profile.aboutHeading}</Reveal>
        {(profile.about || []).map((p, i) => <Reveal as="p" key={i} delay={i * 0.08}>{p}</Reveal>)}
        <motion.div className="stats" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.4 }} variants={stagger(0.12)}>
          {stats.map((s) => (
            <motion.div className="stat" key={s.label} variants={fadeUp}>
              <b><CountUp value={s.value} suffix={s.suffix} /></b>
              <span>{s.label}</span>
            </motion.div>
          ))}
        </motion.div>
      </div>
      <div className="about-photo">
        {profile.photo && (
          <motion.img src={profile.photo} alt={profile.name}
            initial={{ opacity: 0, x: 80 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.3 }}
            transition={{ type: 'spring', stiffness: 50, damping: 14 }} />
        )}
        <motion.p className="about-ribbon" initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ ...spring, delay: 0.4 }}>
          Design since {profile.startYear || 2018}
        </motion.p>
      </div>
    </section>
  );
}

/* ---------------- Contact links ---------------- */
function ContactLinks({ profile, withIcons = true }) {
  const phones = (profile.phones || []).filter(Boolean);
  const Item = ({ href, icon: Icon, children, external }) => (
    <motion.a href={href} whileHover={{ x: 6 }} transition={spring} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {withIcons && <Icon />}<span>{children}</span>
    </motion.a>
  );
  return (
    <>
      {profile.email && <Item href={`mailto:${profile.email}`} icon={FiMail}>{profile.email}</Item>}
      {phones.map((p) => <Item key={p} href={`tel:${digits(p)}`} icon={FiPhone}>{p}</Item>)}
      {phones[0] && <Item href={whatsapp(phones[0])} icon={FaWhatsapp} external>WhatsApp</Item>}
    </>
  );
}

function Socials({ profile }) {
  const list = (profile.social || []).filter((s) => s.url);
  if (!list.length) return null;
  return (
    <div className="socials">
      {list.map((s) => {
        const Icon = iconFor(s.label);
        return (
          <motion.a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label}
            whileHover={{ y: -4, scale: 1.1 }} whileTap={{ scale: 0.9 }} transition={spring}>
            <Icon />
          </motion.a>
        );
      })}
    </div>
  );
}

/* ---------------- CV ---------------- */
function SkillBar({ skill }) {
  const level = Math.max(0, Math.min(100, Number(skill.level) || 0));
  return (
    <motion.li variants={fadeUp}>
      <span>{skill.name}</span>
      <div className="bar" role="img" aria-label={`${skill.name}: ${level}%`}>
        <motion.i initial={{ width: 0 }} whileInView={{ width: `${level}%` }} viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 40, damping: 12, delay: 0.2 }} />
      </div>
      <em><CountUp value={level} suffix="%" duration={1.4} /></em>
    </motion.li>
  );
}

function CV({ profile, cv }) {
  return (
    <section className="cv" id="cv">
      <aside className="cv-side maroon">
        <Reveal className="square sm light" />
        <p className="cv-name">{profile.name}</p>
        <p className="cv-role">{profile.title}</p>
        <div className="cv-contacts"><ContactLinks profile={profile} /></div>
        <motion.p className="cv-big" initial={{ opacity: 0, y: 80 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 50, damping: 12 }}>CV</motion.p>
      </aside>
      <div className="cv-main cream">
        <div className="cv-col">
          <Reveal as="h3"><FiPenTool /> Skill Set</Reveal>
          <motion.ul className="skills" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} variants={stagger(0.07)}>
            {(cv.skills || []).map((s, i) => <SkillBar key={i} skill={s} />)}
          </motion.ul>
          <Reveal as="h3"><FiBookOpen /> Education &amp; Qualifications</Reveal>
          <motion.dl className="timeline" initial="hidden" whileInView="show" viewport={{ once: true }} variants={stagger(0.1)}>
            {(cv.education || []).map((e, i) => (
              <motion.div className="tl-row" key={i} variants={fadeUp}><dt>{e.years}</dt><dd>{e.title}<span>{e.school}</span></dd></motion.div>
            ))}
          </motion.dl>
          <Reveal as="h3"><FiAward /> Awards</Reveal>
          <motion.dl className="timeline" initial="hidden" whileInView="show" viewport={{ once: true }} variants={stagger(0.1)}>
            {(cv.awards || []).map((a, i) => (
              <motion.div className="tl-row" key={i} variants={fadeUp}><dt>{a.year}</dt><dd>{a.title}</dd></motion.div>
            ))}
          </motion.dl>
          <Reveal as="h3">Reference</Reveal>
          <Reveal as="p" className="small">{cv.reference}</Reveal>
        </div>
        <div className="cv-col">
          <Reveal as="h3"><FiBriefcase /> Work Experience</Reveal>
          <div className="jobs">
            {(cv.experience || []).map((j, i) => (
              <motion.div className="job" key={i} initial={{ opacity: 0, x: 40 }} whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.3 }} transition={{ ...spring, delay: i * 0.05 }}>
                <span className="job-dot" />
                <h4>{j.company}<small>{[j.period, j.role].filter(Boolean).join(' · ')}</small></h4>
                <p>{j.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Contents ---------------- */
function Contents({ sections, photo }) {
  return (
    <section className="contents cream" id="work">
      <div className="contents-box">
        <Reveal className="square dark" />
        <Reveal as="h2" className="contents-head">Content</Reveal>
        <motion.ol className="contents-list" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} variants={stagger(0.07)}>
          {sections.map((s, i) => (
            <motion.li key={s.id} variants={{ hidden: { opacity: 0, x: -40 }, show: { opacity: 1, x: 0, transition: spring } }}>
              <motion.a href={`#${s.id}`} whileHover={{ x: 12 }} transition={spring}>
                <span className="c-num">{pad(i + 1)}</span>{s.title}
                <span className="c-count">{s.items.length}<FiArrowRight /></span>
              </motion.a>
            </motion.li>
          ))}
        </motion.ol>
      </div>
      {photo && (
        <motion.img className="contents-ghost" src={photo} alt="" aria-hidden="true"
          initial={{ opacity: 0, x: 60 }} whileInView={{ opacity: 0.14, x: 0 }} viewport={{ once: true }} transition={{ duration: 1.2 }} />
      )}
    </section>
  );
}

/* ---------------- Work sections ---------------- */
function WorkSection({ section, onOpen }) {
  const items = section.items || [];
  const layout = section.layout || 'grid';
  return (
    <section className={`work ${section.theme || 'cream'}`} id={section.id}>
      <div className="work-head">
        <div>
          <motion.h2 className="work-label" initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={spring}>
            <span className="label-bar" />{section.title}
          </motion.h2>
          {section.description && <Reveal as="p" className="work-desc" delay={0.1}>{section.description}</Reveal>}
        </div>
        <span className="work-count">{items.length} {items.length === 1 ? 'piece' : 'pieces'}</span>
      </div>

      {items.length === 0 && <p className="empty">New work coming soon.</p>}

      {layout === 'carousel' && items.length > 0 && <Carousel items={items} onOpen={onOpen} label={section.title} />}

      {layout !== 'carousel' && items.length > 0 && (
        <motion.div className={`grid ${layout}`} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.05 }} variants={stagger(0.06)}>
          {items.map((it, i) => (
            <motion.div key={it.id || i} variants={{ hidden: { opacity: 0, y: 50, scale: 0.95 }, show: { opacity: 1, y: 0, scale: 1, transition: spring } }}>
              <TiltCard className="card" tabIndex={0} role="button" aria-label={`Open ${it.title || 'image'}`}
                onClick={() => onOpen(items, i)} onKeyDown={(e) => e.key === 'Enter' && onOpen(items, i)}>
                <div className="thumb">
                  <img src={it.image} alt={it.title || section.title} loading="lazy" />
                  <span className="glare" />
                </div>
                {layout !== 'logos' && (
                  <div className="caption">
                    <strong>{it.title}</strong>
                    {it.description && <span>{it.description}</span>}
                  </div>
                )}
              </TiltCard>
            </motion.div>
          ))}
        </motion.div>
      )}
    </section>
  );
}

/* ---------------- Contact ---------------- */
function Contact({ profile }) {
  const phone = (profile.phones || []).find(Boolean);
  return (
    <section className="contact maroon" id="contact">
      <motion.div className="contact-glow" animate={{ scale: [1, 1.2, 1], opacity: [0.35, 0.55, 0.35] }} transition={{ duration: 8, repeat: Infinity }} />
      <div className="contact-inner">
        <div>
          <h2>
            {['Let’s', 'work', 'together'].map((w, i) => (
              <motion.span key={w} className="word" initial={{ opacity: 0, y: 60, rotate: 4 }} whileInView={{ opacity: 1, y: 0, rotate: 0 }}
                viewport={{ once: true }} transition={{ type: 'spring', stiffness: 120, damping: 14, delay: i * 0.12 }}>
                {w}{' '}
              </motion.span>
            ))}
          </h2>
          <Reveal as="p" className="contact-lead" delay={0.3}>Need a logo, flyer, book cover or a full brand? Send a message.</Reveal>
          <Reveal className="cta-row" delay={0.45}>
            {profile.email && <Magnetic><a className="btn light" href={`mailto:${profile.email}`}><FiMail /> Email me</a></Magnetic>}
            {phone && <Magnetic><a className="btn outline" href={whatsapp(phone)} target="_blank" rel="noopener noreferrer"><FaWhatsapp /> WhatsApp</a></Magnetic>}
          </Reveal>
        </div>
        <Reveal className="contact-card" delay={0.2}>
          <p className="contact-label">Contact:</p>
          <p className="contact-name">{profile.name}</p>
          <div className="contact-links"><ContactLinks profile={profile} /></div>
          <Socials profile={profile} />
        </Reveal>
      </div>
    </section>
  );
}

function BackToTop() {
  const { scrollY } = useScroll();
  const [show, setShow] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setShow(y > 900));
  return (
    <AnimatePresence>
      {show && (
        <motion.a href="#home" className="to-top" aria-label="Back to top"
          initial={{ opacity: 0, scale: 0.4, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.4, y: 30 }}
          whileHover={{ y: -4 }} whileTap={{ scale: 0.9 }} transition={spring}>
          <FiArrowUp />
        </motion.a>
      )}
    </AnimatePresence>
  );
}

/* ---------------- Page ---------------- */
export default function Site() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000); // free servers can take ~50s to wake up
    const load = (tries) => getContent().then(setData).catch((e) => {
      if (tries > 0 && e.status !== 503) setTimeout(() => load(tries - 1), 4000); else setError(e.message || true);
    });
    load(12);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (data) document.title = `${data.profile.name} — ${data.profile.title} Portfolio`; }, [data]);

  const derived = useMemo(() => {
    if (!data) return null;
    const sections = (data.sections || []).filter((s) => s.visible !== false).map((s) => ({ ...s, items: s.items || [] }));
    const all = sections.flatMap((s) => s.items.map((it) => ({ ...it, section: s.title })));
    const featured = all.filter((it) => it.featured);
    const logos = sections.find((s) => s.layout === 'logos')?.items || [];
    const years = new Date().getFullYear() - (Number(data.profile.startYear) || 2018);
    const stats = [
      { value: years, suffix: '+', label: 'Years designing' },
      { value: all.length, suffix: '+', label: 'Projects shown' },
      { value: logos.length, suffix: '', label: 'Brand logos' },
      { value: sections.length, suffix: '', label: 'Design services' },
    ];
    return { sections, featured, logos, stats };
  }, [data]);

  if (error) {
    return (
      <div className="loading">
        <p className="load-msg">
          {typeof error === 'string' ? error : 'Could not load the portfolio.'}
          <br /><button className="btn" style={{ marginTop: 16 }} onClick={() => window.location.reload()}>Try again</button>
        </p>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="loading">
        <motion.span className="loader" animate={{ rotate: [0, 90, 180, 270, 360], borderRadius: ['0%', '30%', '50%', '30%', '0%'] }} transition={{ duration: 1.6, repeat: Infinity }} />
        <AnimatePresence>
          {slow && (
            <motion.p className="load-note" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              Waking up the portfolio… this can take up to a minute the first time.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const { profile, cv } = data;
  const { sections, featured, logos, stats } = derived;
  const open = (items, index) => setViewer({ items, index });

  return (
    <MotionConfig reducedMotion="user">
      <Topbar name={profile.name} phone={(profile.phones || [])[0]} />
      <main>
        <Cover profile={profile} />
        <Marquee items={logos} title="Brands I’ve designed for" />
        <About profile={profile} stats={stats} />
        <CV profile={profile} cv={cv} />
        <Contents sections={sections} photo={profile.photo} />
        {featured.length > 0 && (
          <section className="work featured black" id="featured">
            <div className="work-head">
              <div>
                <motion.h2 className="work-label" initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={spring}>
                  <span className="label-bar" />Featured work
                </motion.h2>
                <Reveal as="p" className="work-desc">Drag, swipe or use the arrows. Tap any piece to view it full screen.</Reveal>
              </div>
            </div>
            <Carousel items={featured} onOpen={open} variant="feature" autoPlay={5000} label="Featured work" />
          </section>
        )}
        {sections.map((s) => <WorkSection key={s.id} section={s} onOpen={open} />)}
        <Contact profile={profile} />
      </main>
      <footer className="footer">
        <span>© {new Date().getFullYear()} {profile.name}. All rights reserved.</span>
        <Socials profile={profile} />
      </footer>
      <BackToTop />
      <AnimatePresence>{viewer && <Lightbox key="lb" {...viewer} onClose={() => setViewer(null)} />}</AnimatePresence>
    </MotionConfig>
  );
}
