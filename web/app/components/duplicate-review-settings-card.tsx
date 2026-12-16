import { AlertTriangle, ScanSearch } from "lucide-react";
import { useState } from "react";
import { bridgeUrl } from "../lib/hustlenest";

type RecordType = "order" | "expense" | "loss";
type AuditRecord = { id: number; date: string; amount: number; label: string; description: string | null; detail: string | null };
type Scan = {
  pairs: Array<{ fingerprint: string; reason: string; records: AuditRecord[] }>;
  has_more: boolean;
};

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

async function auditRequest<T>(endpoint: string, body: object): Promise<T> {
  const response = await fetch(`${bridgeUrl}/api/duplicates/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json() as { ok: boolean; data?: T; error?: { message: string } };
  if (!response.ok || !payload.ok || !payload.data) {
    throw new Error(payload.error?.message || "Duplicate review could not be completed.");
  }
  return payload.data;
}

export function DuplicateReviewSettingsCard() {
  const [type, setType] = useState<RecordType>("expense");
  const [scan, setScan] = useState<Scan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const review = async (fingerprint?: string, record_id?: number) => {
    const removing = record_id !== undefined;
    if (removing && !window.confirm(type === "order"
      ? `Move order record #${record_id} to Trash?`
      : `Remove ${type} #${record_id}? HustleNest will create a backup first.`)) return;

    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (fingerprint) {
        await auditRequest("resolve", { type, fingerprint, action: removing ? "remove" : "keep", record_id });
        setScan(null);
        setNotice(removing ? `Removed ${type} #${record_id}.` : "Approved both records.");
      }
      setScan(await auditRequest<Scan>("scan", { type }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Duplicate review could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  return <article className="settings-card import-settings-card" id="settings-duplicates">
    <div className="settings-card-heading">
      <span className="setting-icon amber"><ScanSearch size={19} /></span>
      <div><h2>Duplicate review</h2><p>Compare possible duplicates and decide which records to keep.</p></div>
      <button className="secondary-button setting-save" disabled={busy} onClick={() => void review()}>
        <ScanSearch size={14} />{busy ? "Working…" : "Scan records"}
      </button>
    </div>
    <div className="import-controls">
      <label><span>Record type</span><select value={type} disabled={busy} onChange={(event) => {
        setType(event.target.value as RecordType); setScan(null); setError(""); setNotice("");
      }}><option value="expense">Expenses</option><option value="order">Orders</option><option value="loss">Losses</option></select></label>
    </div>
    {error && <div className="settings-feedback error" role="alert"><AlertTriangle size={15} />{error}</div>}
    {notice && <div className="settings-feedback success" role="status">{notice}</div>}
    {scan && !scan.pairs.length && <p role="status">No possible duplicates found.</p>}
    {scan?.has_more && <p>Showing the first 100 pairs. More appear as you review these.</p>}
    {scan?.pairs.map((pair) => <details key={pair.fingerprint} className="duplicate-review-pair">
      <summary><strong>{pair.reason}</strong> · {pair.records.map((record) => `#${record.id}`).join(" and ")}</summary>
      <div className="settings-form">
        {pair.records.map((record) => <div key={record.id}>
          <p><strong>{record.label}</strong> · Record #{record.id} · {record.date} · {currency.format(record.amount)}</p>
          {record.description && <p>{record.description}</p>}
          {record.detail && <p>{record.detail}</p>}
          <button className="secondary-button" disabled={busy} onClick={() => void review(pair.fingerprint, record.id)}>Remove #{record.id}</button>
        </div>)}
        <button className="primary-button" disabled={busy} onClick={() => void review(pair.fingerprint)}>Approve both</button>
      </div>
    </details>)}
  </article>;
}
