import { OCCASIONS, OCCASION_LABELS, LIMITS, type Occasion } from "../../convex/validation";

export type PotFormValues = {
  title: string;
  occasion: Occasion;
  note: string;
  target: string;
  imageUrls: string;
  paymentUrl: string;
  purchaseKey: string;
};

type Props = {
  values: PotFormValues;
  onChange: (values: PotFormValues) => void;
  onSubmit: () => void;
  submitLabel: string;
  // Only the create form asks for a purchase key; editing a pot doesn't.
  askKey?: boolean;
  busy: boolean;
  error: string | null;
};

export function PotForm({ values, onChange, onSubmit, submitLabel, askKey = false, busy, error }: Props) {
  const set = <K extends keyof PotFormValues>(key: K, value: PotFormValues[K]) =>
    onChange({ ...values, [key]: value });

  return (
    <form
      className="pot-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label>
        <span>Title</span>
        <input
          value={values.title}
          maxLength={LIMITS.titleMax}
          placeholder="Maya's 30th birthday"
          required
          onChange={(event) => set("title", event.target.value)}
        />
      </label>

      <label>
        <span>Occasion</span>
        <select value={values.occasion} onChange={(event) => set("occasion", event.target.value as Occasion)}>
          {OCCASIONS.map((option) => (
            <option key={option} value={option}>
              {OCCASION_LABELS[option]}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>
          Short note <em>(optional)</em>
        </span>
        <textarea
          value={values.note}
          maxLength={LIMITS.noteMax}
          rows={4}
          placeholder="What the gift is for, in a line or two."
          onChange={(event) => set("note", event.target.value)}
        />
        <small>Please leave out names, emails and payment details. {values.note.length}/{LIMITS.noteMax}</small>
      </label>

      <label>
        <span>
          Target <em>(optional, in dollars)</em>
        </span>
        <input
          value={values.target}
          inputMode="decimal"
          placeholder="200"
          onChange={(event) => set("target", event.target.value)}
        />
      </label>

      <label>
        <span>
          Gift item links <em>(optional, up to 3)</em>
        </span>
        <textarea
          value={values.imageUrls}
          rows={3}
          placeholder="https://"
          onChange={(event) => set("imageUrls", event.target.value)}
        />
        <small>
          One link per line to a picture of an item in the gift. Friends open each from the pot page; pictures aren't
          shown inside it.
        </small>
      </label>

      <label>
        <span>Your payment link</span>
        <input
          type="url"
          value={values.paymentUrl}
          placeholder="https://"
          required
          onChange={(event) => set("paymentUrl", event.target.value)}
        />
        <small>
          Friends pay this link directly. GiftPot doesn't take the payment or see who has paid, so you track
          contributions yourself.
        </small>
      </label>

      {askKey && (
        <label>
          <span>Purchase key</span>
          <input
            value={values.purchaseKey}
            autoComplete="off"
            spellCheck={false}
            placeholder="From your GiftPot email"
            required
            onChange={(event) => set("purchaseKey", event.target.value)}
          />
          <small>Each key makes one pot. It was in the email after your purchase.</small>
        </label>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <button type="submit" disabled={busy}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
