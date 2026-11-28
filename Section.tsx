import type { ReactNode } from "react";
import { SectionHeader } from "@/components/kit";

// One block of the home page: a heading (with optional "See all" link) and its content.
export default function Section({ id, title, subtitle, href, linkLabel, badge, children, className = "" }: {
  id?: string; title: string; subtitle?: string; href?: string; linkLabel?: string; badge?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section id={id} className={`container-x py-5 md:py-7 ${className}`}>
      <SectionHeader title={title} subtitle={subtitle} href={href} linkLabel={linkLabel} badge={badge} />
      {children}
    </section>
  );
}
