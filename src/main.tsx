import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { App } from "./App";
import { Layout } from "./components/Layout";
import "./styles.css";

const convexUrl = import.meta.env.VITE_CONVEX_URL;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {convexUrl ? (
      <ConvexProvider client={new ConvexReactClient(convexUrl)}>
        <App />
      </ConvexProvider>
    ) : (
      <Layout>
        <section className="card">
          <h1>Pots aren't connected yet</h1>
          <p>The pot service isn't set up for this copy of the app.</p>
        </section>
      </Layout>
    )}
  </StrictMode>,
);
