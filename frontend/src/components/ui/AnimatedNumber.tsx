import { motion, useSpring, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { cn } from "../../utils/cn";

interface AnimatedNumberProps {
  value: number | null | undefined;
  format?: (value: number) => string;
  className?: string;
}

const defaultFormat = (v: number) => v.toFixed(1);

/** Number that springs to each new value instead of jumping. */
export function AnimatedNumber({ value, format = defaultFormat, className }: AnimatedNumberProps) {
  const formatRef = useRef(format);
  formatRef.current = format;
  const spring = useSpring(value ?? 0, { stiffness: 140, damping: 24, mass: 0.7 });
  const text = useTransform(spring, (v) => formatRef.current(v));

  useEffect(() => {
    if (value != null) spring.set(value);
  }, [spring, value]);

  if (value == null) return <span className={cn("tabular", className)}>—</span>;
  return <motion.span className={cn("tabular", className)}>{text}</motion.span>;
}
