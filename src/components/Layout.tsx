import type { ReactNode } from "react";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <header className="masthead">
        <a className="brand" href="/">
          <img src="/logo.svg" alt="" width="36" height="36" />
          <span>GiftPot</span>
        </a>
      </header>
      <main>{children}</main>
      <footer>GiftPot doesn't process payments or track contributions.</footer>
    </div>
  );
}
