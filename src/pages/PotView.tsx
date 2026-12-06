import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { checkGiftItemLink, checkPaymentUrl, OCCASION_LABELS, type Occasion } from "../../convex/validation";
import { Layout } from "../components/Layout";
import { formatCents } from "../lib/money";

export function PotView({ shareId }: { shareId: string }) {
  const pot = useQuery(api.pots.getPublic, { shareId });

  if (pot === undefined) return <Layout><p className="muted">Loading the pot…</p></Layout>;
  if (pot === null) {
    return (
      <Layout>
        <section className="card">
          <h1>No pot here</h1>
          <p>This link doesn't match a pot. Check that you copied all of it.</p>
        </section>
      </Layout>
    );
  }

  // Checked again here, so a link that is not https is never shown as a button.
  const payment = checkPaymentUrl(pot.paymentUrl);
  // Older pots have no gift item links. A stored one that fails the check is left out rather than linked,
  // and the others keep their item numbers.
  const gifts = (pot.imageUrls ?? []).flatMap((url, index) => {
    const checked = checkGiftItemLink(url, index + 1);
    return checked.ok ? [{ item: index + 1, href: checked.value }] : [];
  });

  return (
    <Layout>
      <section className="card">
        <p className="eyebrow">{OCCASION_LABELS[pot.occasion as Occasion] ?? "Occasion"}</p>
        <h1>{pot.title}</h1>
        {pot.note && <p className="note">{pot.note}</p>}
        {pot.targetCents !== undefined && <p className="target">Goal: {formatCents(pot.targetCents)}</p>}
        {gifts.length > 0 && (
          <ul className="image-links">
            {gifts.map((gift) => (
              <li key={gift.item}>
                <a href={gift.href} target="_blank" rel="noopener noreferrer">
                  View gift item {gift.item}
                </a>
              </li>
            ))}
          </ul>
        )}
        {gifts.length > 0 && <p className="muted small">Each link opens an outside web page.</p>}

        {payment.ok ? (
          <a className="button" href={payment.value} target="_blank" rel="noopener noreferrer">
            Chip in via the organizer's payment link
          </a>
        ) : (
          <p className="error">This pot's payment link isn't valid. Ask the organizer for a new one.</p>
        )}

        <p className="muted small">
          You pay the organizer directly through their payment link. GiftPot doesn't take the payment or track who has
          chipped in.
        </p>
      </section>
    </Layout>
  );
}
