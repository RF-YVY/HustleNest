"use client";

import { Boxes, CircleAlert, Factory, Package, Plus, ReceiptText, Repeat2, Trash2, UserRound, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { bridgeUrl, type MaterialOption, type VendorOption } from "../lib/hustlenest";

export type QuickAddType = "customer" | "product" | "material" | "vendor" | "expense" | "recurring" | "loss";
export type EditableRecord = { id: number; type: "customer" | "product" | "material" | "vendor" | "expense" | "recurring" | "loss"; revision: string; values: Record<string, string> };

const choices = [
  { id: "customer" as const, label: "Customer", icon: UserRound },
  { id: "product" as const, label: "Product", icon: Package },
  { id: "material" as const, label: "Material", icon: Boxes },
  { id: "vendor" as const, label: "Vendor", icon: Factory },
  { id: "expense" as const, label: "Expense", icon: ReceiptText },
  { id: "recurring" as const, label: "Recurring", icon: Repeat2 },
  { id: "loss" as const, label: "Loss", icon: CircleAlert },
];

const today = () => new Date().toLocaleDateString("en-CA");
const materialUnits = ["each", "piece", "box", "pack", "case", "bag", "bottle", "can", "roll", "sheet", "foot", "yard", "meter", "inch", "ounce", "pound", "gram", "kilogram", "liter", "gallon", "set", "pair", "dozen"];

function initialValues(type: QuickAddType): Record<string, string> {
  if (type === "recurring") return { category: "", amount: "", frequency: "monthly", start_date: today(), next_occurrence: today(), end_date: "", auto_record: "false", vendor_id: "", notes: "" };
  if (type === "expense" || type === "loss") return { category: "", amount: "", date: today(), description: "", notes: "", vendor_id: "", material_id: "", payment_method: "" };
  if (type === "product") return { sku: "", name: "", description: "", inventory_count: "0", unit_cost: "0", unit_price: "0", status: "Available", cost_components: "[]", materials: "[]" };
  if (type === "material") return { sku: "", name: "", category: "", unit_of_measure: "each", quantity_on_hand: "0", reorder_point: "0", cost_per_unit: "0", vendor_id: "", description: "", notes: "" };
  if (type === "vendor") return { name: "", contact_name: "", email: "", phone: "", website: "", account_number: "", preferred_payment_method: "", notes: "" };
  return { name: "", company: "", email: "", phone: "", address: "", notes: "" };
}

export function QuickAddPanel({ initialType = "customer", editRecord, vendors, materials, onClose, onSaved, onDeleted }: { initialType?: QuickAddType; editRecord?: EditableRecord | null; vendors: VendorOption[]; materials: MaterialOption[]; onClose: () => void; onSaved: (type: QuickAddType, id: number, label: string) => void; onDeleted: (type: QuickAddType, id: number) => void }) {
  const [type, setType] = useState<QuickAddType>(editRecord?.type ?? initialType);
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...initialValues(editRecord?.type ?? initialType), ...(editRecord?.values ?? {}) }));
  const [saving, setSaving] = useState(false);
  const [categoryWorking, setCategoryWorking] = useState(false);
  const [error, setError] = useState("");
  const [deleteArmed, setDeleteArmed] = useState(false);
  const set = (field: string, value: string) => setValues((current) => ({ ...current, [field]: value }));
  const costComponents = (() => { try { const parsed = JSON.parse(values.cost_components || "[]"); return Array.isArray(parsed) ? parsed as Array<{ label: string; amount: string }> : []; } catch { return []; } })();
  const setCostComponents = (components: Array<{ label: string; amount: string }>) => set("cost_components", JSON.stringify(components));
  const productMaterials = (() => { try { const parsed = JSON.parse(values.materials || "[]"); return Array.isArray(parsed) ? parsed as Array<{ material_id: string | number; quantity_required: string | number; include_in_unit_cost?: boolean }> : []; } catch { return []; } })();
  const setProductMaterials = (links: Array<{ material_id: string | number; quantity_required: string | number; include_in_unit_cost?: boolean }>) => set("materials", JSON.stringify(links));
  const switchType = (next: QuickAddType) => { setType(next); setValues(initialValues(next)); setError(""); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || categoryWorking) return;
    setSaving(true);
    setError("");
    try {
      const url = editRecord ? `${bridgeUrl}/api/records/${editRecord.type}/${editRecord.id}` : `${bridgeUrl}/api/quick-add`;
      const response = await fetch(url, { method: editRecord ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editRecord ? { values, expected_revision: editRecord.revision } : { type, values }) });
      const payload = (await response.json()) as { ok: boolean; data?: { id: number; label: string }; error?: { message: string } };
      if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error?.message || "This record could not be saved.");
      onSaved(type, payload.data.id, payload.data.label);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "This record could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const deleteRecord = async () => {
    if (!editRecord) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${bridgeUrl}/api/records/${editRecord.type}/${editRecord.id}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expected_revision: editRecord.revision }) });
      const payload = (await response.json()) as { ok: boolean; error?: { message: string } };
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "This record could not be deleted.");
      onDeleted(editRecord.type, editRecord.id);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "This record could not be deleted.");
      setDeleteArmed(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="composer-backdrop quick-add-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="quick-add-panel" role="dialog" aria-modal="true" aria-labelledby="quick-add-title">
        <div className="quick-add-heading"><div><span>{editRecord ? "Update record" : "Keep work moving"}</span><h2 id="quick-add-title">{editRecord ? `Edit ${type}` : "Quick add"}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close record form"><X size={20} /></button></div>
        {!editRecord ? <div className="quick-add-types" aria-label="Record type">{choices.map(({ id, label, icon: Icon }) => <button type="button" disabled={saving || categoryWorking} className={type === id ? "active" : ""} onClick={() => switchType(id)} key={id}><Icon size={17} /><span>{label}</span></button>)}</div> : <div className="quick-add-edit-type">Changes save to the same local record and appear everywhere it is used.</div>}
        <form className="quick-add-form" onSubmit={submit}>
          {type === "customer" ? <>
            <label><span>Customer name *</span><input autoFocus value={values.name} onChange={(event) => set("name", event.target.value)} required /></label>
            <label><span>Company</span><input value={values.company} onChange={(event) => set("company", event.target.value)} /></label>
            <div className="quick-form-pair"><label><span>Email</span><input type="email" value={values.email} onChange={(event) => set("email", event.target.value)} /></label><label><span>Phone</span><input value={values.phone} onChange={(event) => set("phone", event.target.value)} /></label></div>
            <label><span>Address</span><textarea rows={2} value={values.address} onChange={(event) => set("address", event.target.value)} /></label>
          </> : null}
          {type === "product" ? <>
            <div className="quick-form-pair"><label><span>SKU *</span><input autoFocus value={values.sku} onChange={(event) => set("sku", event.target.value)} required /></label><label><span>Product name *</span><input value={values.name} onChange={(event) => set("name", event.target.value)} required /></label></div>
            <label><span>Description</span><textarea rows={2} value={values.description} onChange={(event) => set("description", event.target.value)} /></label>
            <div className="quick-form-triple"><label><span>Starting stock</span><input type="number" min="0" step="1" value={values.inventory_count} onChange={(event) => set("inventory_count", event.target.value)} /></label><label><span>Unit cost</span><input type="number" min="0" step="0.01" value={values.unit_cost} onChange={(event) => set("unit_cost", event.target.value)} /></label><label><span>Sale price</span><input type="number" min="0" step="0.01" value={values.unit_price} onChange={(event) => set("unit_price", event.target.value)} /></label></div>
            <label><span>Product status</span><select value={values.status} onChange={(event) => set("status", event.target.value)}><option>Ordered</option><option>Available</option><option>Out of Stock</option><option>Discontinued</option></select></label>
            <fieldset className="product-material-editor"><legend>Materials used per product</legend>{productMaterials.map((link, index) => <div key={index}><select aria-label={`Material ${index + 1}`} value={link.material_id} onChange={(event) => setProductMaterials(productMaterials.map((item, row) => row === index ? { ...item, material_id: event.target.value } : item))} required><option value="">Choose material…</option>{materials.map((material) => <option value={material.id} disabled={productMaterials.some((item, row) => row !== index && Number(item.material_id) === material.id)} key={material.id}>{material.name} ({material.unit_of_measure || "unit"})</option>)}</select><input aria-label={`Material ${index + 1} quantity`} type="number" min="0.0001" step="0.01" value={link.quantity_required} onChange={(event) => setProductMaterials(productMaterials.map((item, row) => row === index ? { ...item, quantity_required: event.target.value } : item))} required /><select aria-label={`Material ${index + 1} cost treatment`} value={link.include_in_unit_cost === false ? "track" : "direct"} onChange={(event) => setProductMaterials(productMaterials.map((item, row) => row === index ? { ...item, include_in_unit_cost: event.target.value === "direct" } : item))}><option value="direct">Direct material</option><option value="track">Track only</option></select><button type="button" className="icon-button" aria-label={`Remove material ${index + 1}`} onClick={() => setProductMaterials(productMaterials.filter((_item, row) => row !== index))}><Trash2 size={15} /></button></div>)}<button type="button" className="secondary-button" onClick={() => setProductMaterials([...productMaterials, { material_id: "", quantity_required: "1", include_in_unit_cost: true }])} disabled={!materials.length || productMaterials.length >= Math.min(materials.length, 20)}><Plus size={14} /> Add material</button>{!materials.length ? <small>Add materials first, then link them here.</small> : <small>Direct material adds cost to future product totals and order profit snapshots. Track only records usage without affecting cost.</small>}</fieldset>
            <fieldset className="cost-component-editor"><legend>Extra unit costs</legend>{costComponents.map((component, index) => <div key={index}><input aria-label={`Cost ${index + 1} label`} placeholder="Packaging, labor…" value={component.label} onChange={(event) => setCostComponents(costComponents.map((item, row) => row === index ? { ...item, label: event.target.value } : item))} /><input aria-label={`Cost ${index + 1} amount`} type="number" min="0" step="0.01" placeholder="0.00" value={component.amount} onChange={(event) => setCostComponents(costComponents.map((item, row) => row === index ? { ...item, amount: event.target.value } : item))} /><button type="button" className="icon-button" aria-label={`Remove cost ${index + 1}`} onClick={() => setCostComponents(costComponents.filter((_item, row) => row !== index))}><Trash2 size={15} /></button></div>)}<button type="button" className="secondary-button" onClick={() => setCostComponents([...costComponents, { label: "", amount: "0" }])} disabled={costComponents.length >= 20}><Plus size={14} /> Add extra cost</button></fieldset>
          </> : null}
          {type === "material" ? <>
            <div className="quick-form-pair"><label><span>SKU *</span><input autoFocus value={values.sku} onChange={(event) => set("sku", event.target.value)} required /></label><label><span>Material name *</span><input value={values.name} onChange={(event) => set("name", event.target.value)} required /></label></div>
            <div className="quick-form-pair"><label><span>Category</span><input value={values.category} onChange={(event) => set("category", event.target.value)} /></label><label><span>Unit</span><select value={values.unit_of_measure} onChange={(event) => set("unit_of_measure", event.target.value)}>{values.unit_of_measure && !materialUnits.includes(values.unit_of_measure) ? <option value={values.unit_of_measure}>{values.unit_of_measure}</option> : null}{materialUnits.map((unit) => <option value={unit} key={unit}>{unit[0].toUpperCase() + unit.slice(1)}</option>)}</select></label></div>
            <div className="quick-form-triple"><label><span>On hand</span><input type="number" min="0" step="0.01" value={values.quantity_on_hand} onChange={(event) => set("quantity_on_hand", event.target.value)} /></label><label><span>Reorder at</span><input type="number" min="0" step="0.01" value={values.reorder_point} onChange={(event) => set("reorder_point", event.target.value)} /></label><label><span>Cost / unit</span><input type="number" min="0" step="0.01" value={values.cost_per_unit} onChange={(event) => set("cost_per_unit", event.target.value)} /></label></div>
            <VendorField vendors={vendors} value={values.vendor_id} onChange={(value) => set("vendor_id", value)} />
          </> : null}
          {type === "vendor" ? <>
            <label><span>Vendor name *</span><input autoFocus value={values.name} onChange={(event) => set("name", event.target.value)} required /></label>
            <label><span>Contact name</span><input value={values.contact_name} onChange={(event) => set("contact_name", event.target.value)} /></label>
            <div className="quick-form-pair"><label><span>Email</span><input type="email" value={values.email} onChange={(event) => set("email", event.target.value)} /></label><label><span>Phone</span><input value={values.phone} onChange={(event) => set("phone", event.target.value)} /></label></div>
            <label><span>Website</span><input type="url" value={values.website} onChange={(event) => set("website", event.target.value)} /></label>
            <div className="quick-form-pair"><label><span>Account number</span><input value={values.account_number} onChange={(event) => set("account_number", event.target.value)} /></label><label><span>Preferred payment</span><input value={values.preferred_payment_method} onChange={(event) => set("preferred_payment_method", event.target.value)} /></label></div>
          </> : null}
          {type === "recurring" ? <>
            <div className="quick-form-pair"><label><span>Category *</span><input autoFocus value={values.category} onChange={(event) => set("category", event.target.value)} required placeholder="Rent, software, insurance…" /></label><label><span>Amount *</span><input type="number" min="0.01" step="0.01" value={values.amount} onChange={(event) => set("amount", event.target.value)} required /></label></div>
            <label><span>Frequency *</span><select value={values.frequency} onChange={(event) => set("frequency", event.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="biweekly">Biweekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
            <div className="quick-form-pair"><label><span>Start date *</span><input type="date" value={values.start_date} onChange={(event) => set("start_date", event.target.value)} required /></label><label><span>Next occurrence *</span><input type="date" value={values.next_occurrence} onChange={(event) => set("next_occurrence", event.target.value)} required /></label></div>
            <label><span>End date</span><input type="date" value={values.end_date} onChange={(event) => set("end_date", event.target.value)} /></label>
            <VendorField vendors={vendors} value={values.vendor_id} onChange={(value) => set("vendor_id", value)} />
            <label className="setting-check"><input type="checkbox" checked={values.auto_record === "true"} onChange={(event) => set("auto_record", String(event.target.checked))} /><span>Automatically record when due</span></label>
          </> : null}
          {type === "expense" || type === "loss" ? <>
            <div className="quick-form-pair">
              {type === "expense"
                ? <ExpenseCategoryField value={values.category} onChange={(value) => set("category", value)} disabled={saving || categoryWorking} onBusy={setCategoryWorking} />
                : <label><span>Category *</span><input autoFocus value={values.category} onChange={(event) => set("category", event.target.value)} required placeholder="Damage, waste…" /></label>}
              <label><span>Amount *</span><input type="number" min="0.01" step="0.01" value={values.amount} onChange={(event) => set("amount", event.target.value)} required /></label>
            </div>
            {type === "expense" && !editRecord && <ExpenseAmountLookup key={values.amount} amount={values.amount} disabled={saving} />}
            <label><span>Date *</span><input type="date" value={values.date} onChange={(event) => set("date", event.target.value)} required /></label>
            <label><span>Description</span><input value={values.description} onChange={(event) => set("description", event.target.value)} /></label>
            {type === "expense" ? <><VendorField vendors={vendors} value={values.vendor_id} onChange={(value) => set("vendor_id", value)} /><MaterialField materials={materials} value={values.material_id} onChange={(value) => set("material_id", value)} /><label><span>Payment method</span><input value={values.payment_method} onChange={(event) => set("payment_method", event.target.value)} /></label></> : null}
          </> : null}
          <label><span>Notes</span><textarea rows={3} value={values.notes ?? ""} onChange={(event) => set("notes", event.target.value)} /></label>
          {error ? <p className="quick-add-error" role="alert">{error}</p> : null}
          <div className="quick-add-actions">{editRecord ? (!deleteArmed ? <button type="button" className="danger-text-button" onClick={() => setDeleteArmed(true)}><Trash2 size={14} /> {type === "product" ? "Move to trash" : "Delete"}</button> : <button type="button" className="danger-button" onClick={() => void deleteRecord()} disabled={saving || categoryWorking}>Confirm {type === "product" ? "move" : "delete"}</button>) : null}<span /><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving || categoryWorking}>{saving ? "Saving…" : editRecord ? "Save changes" : `Save ${type}`}</button></div>
        </form>
      </aside>
    </div>
  );
}

function ExpenseAmountLookup({ amount, disabled }: { amount: string; disabled: boolean }) {
  type Match = { id: number; date: string; category: string; description: string; vendor: string };
  const [result, setResult] = useState<{ matches: Match[]; has_more: boolean } | null>(null);
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);

  const search = async () => {
    setSearching(true);
    setError("");
    setResult(null);
    try {
      const query = new URLSearchParams({ amount });
      const response = await fetch(`${bridgeUrl}/api/expenses/amount-search?${query}`);
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "Expense search failed.");
      setResult(payload.data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Expense search failed.");
    } finally {
      setSearching(false);
    }
  };

  return <div className="expense-amount-lookup">
    <button type="button" className="secondary-button" disabled={disabled || searching || !amount || Number(amount) <= 0}
      onClick={() => void search()}>{searching ? "Searching…" : "Find expenses with this amount"}</button>
    {error && <p className="quick-add-error" role="alert">{error}</p>}
    {result && <>
      <p role="status">{result.matches.length
        ? `${result.matches.length}${result.has_more ? "+" : ""} matching expenses for $${Number(amount).toFixed(2)}`
        : `No expenses found for $${Number(amount).toFixed(2)}.`}</p>
      {result.matches.length > 0 && <ul>{result.matches.map((match) => <li key={match.id}>
        <strong>{match.date} · {match.category}</strong>
        {match.vendor && <span>{match.vendor}</span>}
        {match.description && <span>{match.description}</span>}
      </li>)}</ul>}
    </>}
  </div>;
}

async function expenseCategories(method: "GET" | "PUT" | "DELETE", category?: string, signal?: AbortSignal) {
  const response = await fetch(`${bridgeUrl}/api/expense-categories`, {
    method, signal,
    ...(category === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category }) }),
  });
  const payload = await response.json() as { ok: boolean; data?: { categories: string[] }; error?: { message: string } };
  if (!response.ok || !payload.ok || !payload.data) {
    throw new Error(payload.error?.message || "Could not update expense categories.");
  }
  return payload.data.categories;
}

function ExpenseCategoryField({ value, onChange, disabled, onBusy }: { value: string; onChange: (value: string) => void; disabled: boolean; onBusy: (busy: boolean) => void }) {
  const [categories, setCategories] = useState<string[]>([]);
  const [manual, setManual] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    expenseCategories("GET", undefined, controller.signal)
      .then(setCategories)
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not load saved categories. You can still enter a category.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const selected = categories.indexOf(value);
  const entering = manual || (Boolean(value) && selected < 0);
  const updateList = async (method: "PUT" | "DELETE") => {
    onBusy(true);
    setError("");
    try {
      const category = value.trim();
      const updated = await expenseCategories(method, category);
      setCategories(updated);
      onChange(method === "PUT" ? category : "");
      setManual(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update expense categories.");
    } finally {
      onBusy(false);
    }
  };

  return <div className="expense-category-field">
    <label><span>Category *</span>
      <select value={entering ? "new" : selected < 0 ? "" : String(selected)} disabled={disabled}
        onChange={(event) => {
          const next = event.target.value;
          setManual(next === "new");
          onChange(next && next !== "new" ? categories[Number(next)] : "");
        }} required>
        <option value="">{loading ? "Loading categories…" : "Choose a category…"}</option>
        {categories.map((category, index) => <option value={index} key={category}>{category}</option>)}
        <option value="new">Type a category…</option>
      </select>
    </label>
    {entering ? <>
      <label><span>Category name</span><input autoFocus required maxLength={120} value={value}
        disabled={disabled} onChange={(event) => onChange(event.target.value)} placeholder="Supplies, shipping…" /></label>
      <button type="button" className="secondary-button" disabled={disabled || loading || !value.trim()}
        onClick={() => void updateList("PUT")}><Plus size={14} /> Add to list</button>
    </> : selected >= 0 ? <button type="button" className="danger-text-button" disabled={disabled}
      onClick={() => void updateList("DELETE")}><Trash2 size={14} /> Remove from list</button> : null}
    {error && <p className="quick-add-error" role="alert">{error}</p>}
  </div>;
}

function VendorField({ vendors, value, onChange }: { vendors: VendorOption[]; value: string; onChange: (value: string) => void }) {
  return <label><span>Vendor</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">No vendor</option>{vendors.map((vendor) => <option value={vendor.id} key={vendor.id}>{vendor.name}</option>)}</select></label>;
}

function MaterialField({ materials, value, onChange }: { materials: MaterialOption[]; value: string; onChange: (value: string) => void }) {
  return <label><span>Related material</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">No material</option>{materials.map((material) => <option value={material.id} key={material.id}>{material.name} ({material.sku})</option>)}</select></label>;
}
