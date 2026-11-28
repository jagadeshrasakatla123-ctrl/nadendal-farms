// PAGE TRANSITION – every page fades in softly when you move between pages.
// (A template, unlike a layout, is re-created on each navigation, so the animation replays.)
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
