import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/** Fade + 12px rise on route change; disabled when the user prefers reduced motion. */
export function PageTransition({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
      style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}
    >
      {children}
    </motion.div>
  );
}
