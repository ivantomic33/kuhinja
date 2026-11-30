"use client";

import { usePathname } from "next/navigation";
import { motion, MotionConfig } from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { PressableButtonContext, type NativeButtonProps } from "./PrimaryButton";

// Motion reserves some native event names. Pass those HTML props straight to the DOM.
const MotionButton = motion.create(function NativeButton({
  buttonProps, ...motionProps
}: NativeButtonProps & { buttonProps: Omit<NativeButtonProps, "ref" | "style"> }) {
  return <button {...motionProps} {...buttonProps} />;
});

function PressableButton({ ref, style, ...buttonProps }: NativeButtonProps) {
  const reduced = usePrefersReducedMotion();
  return (
    <MotionButton
      ref={ref}
      style={style}
      buttonProps={buttonProps}
      whileTap={buttonProps.disabled || reduced ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.1 }}
    />
  );
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const animation = document.querySelector("main")?.animate?.(
      [{ opacity: 0.96 }, { opacity: 1 }],
      { duration: 180, easing: "ease-out" }
    );
    return () => animation?.cancel();
  }, [pathname, reduced]);

  return (
    <MotionConfig reducedMotion="user">
      <PressableButtonContext.Provider value={PressableButton}>
        {children}
      </PressableButtonContext.Provider>
    </MotionConfig>
  );
}
