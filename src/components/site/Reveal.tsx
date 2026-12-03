import { motion, type HTMLMotionProps, type Variants } from "framer-motion";

// Entrada de uma seção em partes: cada filho <Reveal.Item> sobe 24px com
// opacidade, em sequência de 70ms, uma vez só, quando a seção entra na tela.
const group: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.07 } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 24 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } },
};

export function Reveal({ children, ...rest }: HTMLMotionProps<"div">) {
  return (
    <motion.div
      variants={group}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount: 0.15 }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function RevealItem({ children, ...rest }: HTMLMotionProps<"div">) {
  return (
    <motion.div variants={item} {...rest}>
      {children}
    </motion.div>
  );
}
