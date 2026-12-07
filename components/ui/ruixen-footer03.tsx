"use client";

import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { m } from "framer-motion";
import { LazyDomMotion } from "./LazyDomMotion";

interface Props {
  className?: string;
  children: ReactNode;
  delay?: number;
}

const Container = ({
  children,
  className,
  delay = 0.2,
}: Props) => {
  return (
    <LazyDomMotion>
      <m.div
        className={cn("w-full motion-reduce:transform-none!", className)}
        initial={false}
        whileInView={{ y: [12, 0] }}
        viewport={{ once: true }}
        transition={{ delay, duration: 0.4, ease: "easeOut" }}
      >
        {children}
      </m.div>
    </LazyDomMotion>
  );
};

type FooterLayoutProps = {
  brand: ReactNode;
  navigation: ReactNode;
  details?: ReactNode;
  copyright: ReactNode;
};

export function RuixenFooterLayout({ brand, navigation, details, copyright }: FooterLayoutProps) {
  return (
    <footer className="border-t border-border bg-background text-text" data-footer-layout="ruixen">
      <div className="mx-auto w-full max-w-6xl px-6 pb-8 pt-16 lg:px-8 lg:pt-24">
        <div className="grid gap-10 md:grid-cols-3">
          <Container>{brand}</Container>
          <Container delay={0.1} className="md:col-span-2">{navigation}</Container>
        </div>
        {details && <div className="mt-10 border-t border-border pt-6">{details}</div>}
        <Container delay={0.2} className="mt-12 border-t border-border pt-6 text-center text-sm text-text-muted">
          {copyright}
        </Container>
      </div>
    </footer>
  );
}

export default function Footer_03() {
  return (
    <RuixenFooterLayout
      brand={
          <div className="flex flex-col items-start justify-start md:max-w-[200px]">
            <div className="flex items-center gap-2">
              <Image
                src="/ruixen-logo-light.png"
                alt="Ruixen Logo"
                width={40}
                height={40}
                className="rounded-full h-10 w-10 block dark:hidden"
              />
              <Image
                src="/ruixen-logo-dark.png"
                alt="Ruixen Logo"
                width={40}
                height={40}
                className="rounded-full h-10 w-10 hidden dark:block"
              />
            </div>
            <p className="text-text-muted mt-4 text-sm text-start">
              Build better UIs faster with Ruixen – the AI-enhanced component
              library for modern teams.
            </p>
          </div>
      }
      navigation={
        <div className="grid grid-cols-2 gap-8">
          <div className="md:grid md:grid-cols-2 md:gap-8">
            <Container delay={0.1} className="h-auto">
              <h3 className="text-base font-normal text-text">Ruixen</h3>
              <ul className="mt-4 text-sm text-text-muted space-y-4">
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Components
                  </Link>
                </li>
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Pricing
                  </Link>
                </li>
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Use Cases
                  </Link>
                </li>
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Language Support
                  </Link>
                </li>
              </ul>
            </Container>
            <Container delay={0.2} className="h-auto">
              <div className="mt-10 md:mt-0 flex flex-col">
                <h3 className="text-base font-normal text-text">
                  Solutions
                </h3>
                <ul className="mt-4 text-sm text-text-muted space-y-4">
                  <li>
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Developers
                    </Link>
                  </li>
                  <li className="mt-2">
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Design Teams
                    </Link>
                  </li>
                  <li className="mt-2">
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Startups
                    </Link>
                  </li>
                  <li className="mt-2">
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Enterprises
                    </Link>
                  </li>
                </ul>
              </div>
            </Container>
          </div>
          <div className="md:grid md:grid-cols-2 md:gap-8">
            <Container delay={0.3} className="h-auto">
              <h3 className="text-base font-normal text-text">
                Resources
              </h3>
              <ul className="mt-4 text-sm text-text-muted space-y-4">
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Documentation
                  </Link>
                </li>
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Component Guides
                  </Link>
                </li>
                <li className="mt-2">
                  <Link
                    href="#"
                    className="link hover:text-text transition-all duration-300"
                  >
                    Support Center
                  </Link>
                </li>
              </ul>
            </Container>
            <Container delay={0.4} className="h-auto">
              <div className="mt-10 md:mt-0 flex flex-col">
                <h3 className="text-base font-normal text-text">
                  Company
                </h3>
                <ul className="mt-4 text-sm text-text-muted space-y-4">
                  <li>
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Our Story
                    </Link>
                  </li>
                  <li className="mt-2">
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Privacy Policy
                    </Link>
                  </li>
                  <li className="mt-2">
                    <Link
                      href="#"
                      className="link hover:text-text transition-all duration-300"
                    >
                      Terms of Service
                    </Link>
                  </li>
                </ul>
              </div>
            </Container>
          </div>
        </div>
      }
      copyright={<p>&copy; {new Date().getFullYear()} Ruixen. Built for UI excellence.</p>}
    />
  );
}
