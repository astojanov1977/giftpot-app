import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { checkPotFields, parseImageUrlLines, type Occasion } from "../../convex/validation";
import { PotForm, type PotFormValues } from "../components/PotForm";
import { Layout } from "../components/Layout";
import { parseTargetCents, formatCents } from "../lib/money";
import { messageFrom } from "../lib/errors";
import { editTokenFromHash, potPath } from "../lib/tokens";

export function EditPot({ shareId }: { shareId: string }) {
  const editToken = editTokenFromHash(window.location.hash);
  const pot = useQuery(api.pots.getForEdit, editToken ? { shareId, editToken } : "skip");

  if (!editToken) {
    return (
      <Layout>
        <section className="card">
          <h1>Edit link incomplete</h1>
          <p>Open the full private edit link you were given. It ends with the part after the # sign.</p>
        </section>
      </Layout>
    );
  }
  if (pot === undefined) return <Layout><p className="muted">Loading the pot…</p></Layout>;
  if (pot === null) {
    return (
      <Layout>
        <section className="card">
          <h1>Edit link doesn't match</h1>
          <p>This edit link doesn't match a pot. Check that you copied all of it.</p>
        </section>
      </Layout>
    );
  }
  // Mounted once, from the first pot loaded. Keying on updatedAt would remount it after each save and drop the saved message.
  return <EditForm shareId={shareId} editToken={editToken} initial={pot} />;
}

type Pot = {
  title: string;
  occasion: string;
  note: string;
  targetCents?: number;
  paymentUrl: string;
  imageUrls?: string[];
};

function EditForm({ shareId, editToken, initial }: { shareId: string; editToken: string; initial: Pot }) {
  const updatePot = useMutation(api.pots.update);
  const [values, setValues] = useState<PotFormValues>({
    title: initial.title,
    occasion: initial.occasion as Occasion,
    note: initial.note,
    target: initial.targetCents === undefined ? "" : String(initial.targetCents / 100),
    imageUrls: (initial.imageUrls ?? []).join("\n"),
    paymentUrl: initial.paymentUrl,
    purchaseKey: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit() {
    setError(null);
    setSaved(false);
    const checked = checkPotFields({
      title: values.title,
      occasion: values.occasion,
      note: values.note,
      targetCents: parseTargetCents(values.target),
      paymentUrl: values.paymentUrl,
      imageUrls: parseImageUrlLines(values.imageUrls),
    });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    try {
      await updatePot({ ...checked.value, shareId, editToken });
      setSaved(true);
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout>
      <section className="card">
        <h1>Edit your pot</h1>
        <p className="muted small">
          Currently live at <a href={potPath(shareId)}>{potPath(shareId)}</a>
          {initial.targetCents !== undefined && <> · goal {formatCents(initial.targetCents)}</>}
        </p>
        {saved && <p className="saved" role="status">Saved. Friends see the change at the same link.</p>}
        <PotForm
          values={values}
          onChange={setValues}
          onSubmit={submit}
          submitLabel="Save changes"
          busy={busy}
          error={error}
        />
      </section>
    </Layout>
  );
}
