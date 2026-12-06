import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { checkPotFields, parseImageUrlLines } from "../../convex/validation";
import { PotForm, type PotFormValues } from "../components/PotForm";
import { Layout } from "../components/Layout";
import { parseTargetCents } from "../lib/money";
import { messageFrom } from "../lib/errors";
import { editPath, potPath, randomToken } from "../lib/tokens";

const EMPTY: PotFormValues = {
  title: "",
  occasion: "birthday",
  note: "",
  target: "",
  imageUrls: "",
  paymentUrl: "",
  purchaseKey: "",
};

type Made = { shareId: string; editToken: string };

export function CreatePot() {
  const createPot = useMutation(api.pots.create);
  const [values, setValues] = useState<PotFormValues>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);

  async function submit() {
    setError(null);
    const fields = {
      title: values.title,
      occasion: values.occasion,
      note: values.note,
      targetCents: parseTargetCents(values.target),
      paymentUrl: values.paymentUrl,
      imageUrls: parseImageUrlLines(values.imageUrls),
    };
    const checked = checkPotFields(fields);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    const shareId = randomToken(16);
    const editToken = randomToken(32);
    setBusy(true);
    try {
      await createPot({ ...checked.value, purchaseKey: values.purchaseKey.trim(), shareId, editToken });
      setMade({ shareId, editToken });
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setBusy(false);
    }
  }

  if (made) {
    const shareUrl = `${window.location.origin}${potPath(made.shareId)}`;
    const editUrl = `${window.location.origin}${editPath(made.shareId, made.editToken)}`;
    return (
      <Layout>
        <section className="card">
          <h1>Your pot is ready</h1>
          <p>Send the share link to friends. Anyone with it can see the pot.</p>
          <p className="copy-line"><code>{shareUrl}</code></p>
          <a className="button" href={potPath(made.shareId)}>Open the pot</a>

          <h2>Your private edit link</h2>
          <p className="warning">
            Keep this link to yourself. Anyone who has it can change the pot. It is shown only once, so copy it now.
          </p>
          <p className="copy-line"><code>{editUrl}</code></p>
        </section>
      </Layout>
    );
  }

  return (
    <Layout>
      <section className="card">
        <h1>Start a shared gift</h1>
        <p>Make one pot for a birthday, wedding or farewell, and send friends a single link to chip in.</p>
        <PotForm
          values={values}
          onChange={setValues}
          onSubmit={submit}
          submitLabel="Make the pot"
          askKey
          busy={busy}
          error={error}
        />
      </section>
    </Layout>
  );
}
