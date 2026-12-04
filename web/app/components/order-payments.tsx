import { Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { bridgeUrl, type BridgeOrder, type Order } from "../lib/hustlenest";

export function OrderPayments({ order, currency, onSaved }: { order: Order; currency: (amount: number) => string; onSaved: (updated: BridgeOrder) => void }) {
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState("payment");
  const [paidAt, setPaidAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef<{ values: string; id: string } | null>(null);
  const remaining = order.balanceDue ?? order.total;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const payment = { amount, kind, paid_at: paidAt ? new Date(paidAt).toISOString() : "" };
      const values = JSON.stringify(payment);
      if (retry.current?.values !== values) retry.current = { values, id: crypto.randomUUID() };
      const response = await fetch(`${bridgeUrl}/api/orders/${order.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payment, request_id: retry.current.id }),
      });
      const payload = await response.json() as { ok: boolean; data?: BridgeOrder; error?: { message: string } };
      if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error?.message || "The payment could not be saved.");
      retry.current = null;
      setAdding(false);
      setAmount("");
      setKind("payment");
      setPaidAt("");
      onSaved(payload.data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The payment could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="detail-section order-activity" aria-label="Order payments">
      <div className="section-heading">
        <h3>Payments</h3>
        {!adding && order.live && order.status !== "Cancelled" && remaining > 0 && (
          <button type="button" className="secondary-button" onClick={() => { setError(""); setAdding(true); }}><Plus size={15} /> Add payment</button>
        )}
      </div>
      {(order.depositRequired ?? 0) > 0 && <p>Required deposit <strong>{currency(order.depositRequired ?? 0)}</strong></p>}
      {adding && (
        <form className="form-grid" onSubmit={(event) => void save(event)}>
          <label className="field"><span>Amount received</span><input autoFocus required type="number" min="0.01" max={remaining} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={saving} /></label>
          <label className="field"><span>Payment type</span><select value={kind} onChange={(event) => setKind(event.target.value)} disabled={saving}><option value="payment">Payment</option><option value="deposit">Deposit</option></select></label>
          <label className="field wide"><span>Date and time received (optional)</span><input type="datetime-local" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} disabled={saving} /><small>Leave blank to use the current date and time.</small></label>
          {error && <p className="field wide" role="alert">{error}</p>}
          <div className="detail-actions order-payment-actions">
            <button type="submit" className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save payment"}</button>
            <button type="button" className="secondary-button" onClick={() => setAdding(false)} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}
      {order.payments?.map((payment) => (
        <div className="order-activity-row" key={payment.id}>
          <div><strong>{payment.kind === "deposit" ? "Deposit" : "Payment"}</strong> <time dateTime={payment.paid_at} title={`Recorded ${new Date(payment.recorded_at).toLocaleString()}`}>{new Date(payment.paid_at).toLocaleString()}</time></div>
          <strong>{currency(Number(payment.amount))}</strong>
        </div>
      ))}
    </section>
  );
}
