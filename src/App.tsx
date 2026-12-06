import { CreatePot } from "./pages/CreatePot";
import { PotView } from "./pages/PotView";
import { EditPot } from "./pages/EditPot";
import { Layout } from "./components/Layout";

// The pot pages are reached only by their links, so the router is a plain path match.
export function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return <CreatePot />;

  const pot = /^\/pot\/([A-Za-z0-9_-]+)(\/edit)?$/.exec(path);
  if (pot && pot[2]) return <EditPot shareId={pot[1]} />;
  if (pot) return <PotView shareId={pot[1]} />;

  return (
    <Layout>
      <section className="card">
        <h1>Page not found</h1>
        <p>Start a shared gift from the <a href="/">home page</a>.</p>
      </section>
    </Layout>
  );
}
