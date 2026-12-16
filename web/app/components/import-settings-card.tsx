import { AlertTriangle, Check, FileSpreadsheet, RefreshCw, Upload, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { bridgeUrl } from "../lib/hustlenest";
import type { ImportPreviewData, ImportResultData, ImportType } from "../lib/hustlenest";

type UploadPayload = { name: string; content_base64: string };
type ReviewedRow = {
  line: number; source_vendor: string; source_category: string; vendor_key: string; category_key: string;
  vendor_id: number | null; category: string; date: string; amount: string; description: string; error: string;
  vendor_match: "exact" | "similar" | "ambiguous" | "unmatched" | "manual" | "default";
};

const importLabels: Record<ImportType, string> = {
  expenses: "Expenses", losses: "Losses", orders: "Orders", products: "Products",
  materials: "Materials", customers: "Customers", vendors: "Vendors",
};

function groups(rows: ReviewedRow[], field: "vendor" | "category") {
  const grouped = new Map<string, { label: string; count: number }>();
  for (const row of rows) {
    const key = row[`${field}_key`];
    const group = grouped.get(key);
    if (group) group.count += 1;
    else grouped.set(key, { label: row[`source_${field}`], count: 1 });
  }
  return [...grouped];
}

const readUpload = (file: File) => new Promise<UploadPayload>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("The selected file could not be read."));
  reader.onload = () => {
    const encoded = String(reader.result ?? "").split(",", 2)[1];
    if (!encoded) reject(new Error("The selected file is empty."));
    else resolve({ name: file.name, content_base64: encoded });
  };
  reader.readAsDataURL(file);
});

export function WorkspaceImport({ types, onImported }: { types: readonly ImportType[]; onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [importType, setImportType] = useState<ImportType>(types[0]);
  const [defaultCategory, setDefaultCategory] = useState("");
  const [customCategory, setCustomCategory] = useState(false);
  const [defaultVendor, setDefaultVendor] = useState<number | null>(null);
  const [vendorGroups, setVendorGroups] = useState<Record<string, number | null>>({});
  const [categoryGroups, setCategoryGroups] = useState<Record<string, string>>({});
  const [rowCategories, setRowCategories] = useState<Record<number, string>>({});
  const [vendorCategories, setVendorCategories] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState<ReviewedRow[]>([]);
  const [reviewSignature, setReviewSignature] = useState("");
  const [page, setPage] = useState(0);
  const [upload, setUpload] = useState<UploadPayload | null>(null);
  const [preview, setPreview] = useState<ImportPreviewData | null>(null);
  const [mappings, setMappings] = useState<Record<number, string>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [working, setWorking] = useState<"preview" | "review" | "import" | "">("");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [result, setResult] = useState<ImportResultData | null>(null);

  const requestPreview = async (filePayload: UploadPayload, type: ImportType) => {
    setRowCategories({});
    setWorking("preview"); setMessage(null); setResult(null);
    setReviewed([]); setReviewSignature(""); setVendorGroups({}); setCategoryGroups({}); setVendorCategories({});
    try {
      const response = await fetch(`${bridgeUrl}/api/imports/preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ import_type: type, file: filePayload }) });
      const payload = await response.json() as { ok: boolean; data?: ImportPreviewData; error?: { message: string } };
      if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error?.message || "The file could not be previewed.");
      setPreview(payload.data);
      setDefaultCategory(payload.data.default_category);
      setCustomCategory(false);
      setDefaultVendor(payload.data.default_vendor);
      setMappings(Object.fromEntries(payload.data.columns.map((column) => [column.index, column.suggested_field])));
      setMessage({ tone: "success", text: `${payload.data.columns.length} columns loaded and mapped where possible.` });
    } catch (error) {
      setPreview(null); setMappings({});
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "The file could not be previewed." });
    } finally { setWorking(""); }
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setUpload(null);
    setPreview(null);
    setResult(null);
    if (file.size > 12 * 1024 * 1024) { setMessage({ tone: "error", text: "Import files must be 12 MB or smaller." }); return; }
    setWorking("preview");
    try { const next = await readUpload(file); setUpload(next); await requestPreview(next, importType); }
    catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "The file could not be read." });
      setWorking("");
    }
  };

  const changeType = (next: ImportType) => { setImportType(next); if (upload) void requestPreview(upload, next); };
  const mappedTargets = new Set(Object.values(mappings).filter(Boolean));
  const missingRequired = preview?.fields.filter((field) => field.required && !mappedTargets.has(field.name)) ?? [];
  const expense = importType === "expenses";
  const finance = expense || importType === "losses";
  const settings = {
    default_category: defaultCategory, default_vendor: defaultVendor,
    vendor_groups: vendorGroups, category_groups: categoryGroups, vendor_categories: vendorCategories,
    mappings: Object.entries(mappings).filter(([, target]) => target)
      .map(([source, target]) => ({ source_column: Number(source), target_field: target })),
  };
  const signature = JSON.stringify(settings);
  const reviewCurrent = signature === reviewSignature;
  const categoryOptions = [...new Set([...(preview?.categories ?? []), defaultCategory, ...reviewed.map((row) => row.source_category)].filter(Boolean))].sort();
  const vendorNames = new Map(preview?.vendors.map((vendor) => [vendor.id, vendor.name]));
  const reviewedVendors = new Map(reviewed.map((row) => [row.vendor_key, row]));
  const changeMapping = (column: number, field: string) => {
    setMappings((current) => ({ ...current, [column]: field }));
    setReviewed([]); setReviewSignature(""); setVendorGroups({}); setCategoryGroups({}); setVendorCategories({});
  };

  const reviewRows = async () => {
    if (!upload || missingRequired.length) return;
    setWorking("review"); setMessage(null); setReviewSignature("");
    try {
      const response = await fetch(`${bridgeUrl}/api/imports/review`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ import_type: importType, file: upload, ...settings }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "Rows could not be reviewed.");
      setReviewed(payload.data.rows);
      setPage(0);
      setReviewSignature(signature);
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Rows could not be reviewed." });
    } finally { setWorking(""); }
  };

  const runImport = async () => {
    if (submitting.current || !upload || !preview || missingRequired.length || (finance && !reviewCurrent)) return;
    submitting.current = true;
    setWorking("import"); setMessage(null); setResult(null);
    try {
      const response = await fetch(`${bridgeUrl}/api/imports/execute`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ import_type: importType, file: upload, skip_duplicates: skipDuplicates, ...settings, row_categories: rowCategories }) });
      const payload = await response.json() as { ok: boolean; data?: ImportResultData; error?: { message: string } };
      if (!response.ok || !payload.ok || !payload.data) throw new Error(payload.error?.message || "The import could not be completed.");
      setResult(payload.data);
      setUpload(null); setPreview(null); setReviewed([]); setReviewSignature("");
      setMessage({ tone: payload.data.error_count ? "error" : "success", text: payload.data.error_count
        ? `Import finished with ${payload.data.error_count} row errors. Review the results below.`
        : `Import complete. ${payload.data.imported_count} saved and ${payload.data.skipped_count} skipped.` });
      if (payload.data.imported_count) onImported();
    } catch (error) { setMessage({ tone: "error", text: error instanceof Error ? error.message : "The import could not be completed." }); }
    finally { submitting.current = false; setWorking(""); }
  };

  return <article className="settings-card import-settings-card" id="settings-import">
    <div className="settings-card-heading"><span className="setting-icon amber"><FileSpreadsheet size={19} /></span><div><h2>Import {types.length === 1 ? importLabels[importType].toLowerCase() : "expenses and losses"}</h2></div><button className="secondary-button setting-save" onClick={() => input.current?.click()} disabled={Boolean(working)}><Upload size={14} />Choose CSV or Excel file</button></div>
    <input ref={input} className="visually-hidden" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ""; }} />
    {(types.length > 1 || (preview && importType !== "vendors")) && <div className="import-controls">
      {types.length > 1 && <label><span>Import as</span><select value={importType} disabled={Boolean(working)} onChange={(event) => changeType(event.target.value as ImportType)}>
        {types.map((type) => <option key={type} value={type}>{importLabels[type]}</option>)}
      </select></label>}
      {preview && <label className="setting-check"><input type="checkbox" checked={skipDuplicates} disabled={Boolean(working)} onChange={(event) => setSkipDuplicates(event.target.checked)} />
        <span>{skipDuplicates ? "Skip matching records" : preview?.default_category ? "Import matches for duplicate review" : "Update matching records and preserve unmapped data"}</span>
      </label>}
    </div>}
    {message ? <div className={`settings-feedback ${message.tone}`} role="status">{message.tone === "success" ? <Check size={15} /> : <AlertTriangle size={15} />}{message.text}</div> : null}
    {working === "preview" ? <div className="import-loading"><RefreshCw size={18} />Reading file and suggesting mappings…</div> : null}
    {preview ? <>
      {importType === "vendors" && <p>Matching vendors keep their existing details. The import fills blank fields and adds new vendors.</p>}
      <div className="import-file-summary"><FileSpreadsheet size={18} /><span><strong>{preview.file.name}</strong><small>{(preview.file.size_bytes / 1024).toFixed(1)} KB · {preview.file.source_detail}</small></span></div>
      {finance && <div className="settings-form">
        {expense && <label><span>Vendor for rows without a vendor</span><select value={defaultVendor ?? ""} disabled={Boolean(working)} onChange={(event) => setDefaultVendor(event.target.value ? Number(event.target.value) : null)}>
          <option value="">No vendor</option>
          {preview.vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
        </select></label>}
        <label><span>Default category for blank or unmapped rows</span>
          <select value={customCategory ? "custom" : `category:${defaultCategory}`} disabled={Boolean(working)} onChange={(event) => {
            const choice = event.target.value;
            setCustomCategory(choice === "custom");
            if (choice !== "custom") setDefaultCategory(choice.slice("category:".length));
          }}>
            {categoryOptions.map((category) => <option key={category} value={`category:${category}`}>{category}</option>)}
            <option value="custom">Type a category…</option>
          </select>
        </label>
        {customCategory && <label><span>Custom default category</span>
          <input maxLength={120} value={defaultCategory} placeholder={preview.default_category} disabled={Boolean(working)} onChange={(event) => setDefaultCategory(event.target.value)} />
        </label>}
      </div>}
      <div className="import-mapping-list"><div><strong>Source column</strong><strong>Sample values</strong><strong>HustleNest field</strong></div>{preview.columns.map((column) => <div key={column.index}><span><strong>{column.name}</strong></span><small>{column.sample_values.filter(Boolean).slice(0, 3).join(" · ") || "No sample"}</small><select aria-label={`Map ${column.name}`} value={mappings[column.index] ?? ""} disabled={Boolean(working)} onChange={(event) => changeMapping(column.index, event.target.value)}><option value="">Skip column</option>{preview.fields.map((field) => <option key={field.name} value={field.name} disabled={mappedTargets.has(field.name) && mappings[column.index] !== field.name}>{field.label}{field.required ? " *" : ""}</option>)}</select></div>)}</div>
      {missingRequired.length ? <div className="import-required"><XCircle size={16} /><span>Map required field{missingRequired.length === 1 ? "" : "s"}: {missingRequired.map((field) => field.label).join(", ")}</span></div> : null}
      {finance && <>
        {reviewed.length > 0 && <div className="settings-form">
          {expense && groups(reviewed, "vendor").some(([key]) => key) && <details>
            <summary>Correct vendor groups</summary>
            {groups(reviewed, "vendor").filter(([key]) => key).map(([key, group]) => <div className="settings-form" key={key}><label>
              <span>{group.label} ({group.count} rows)</span>
              <select disabled={Boolean(working)} value={Object.hasOwn(vendorGroups, key) ? vendorGroups[key] ?? "none" : ""} onChange={(event) => {
                const choice = event.target.value;
                setVendorGroups((current) => {
                  const next = { ...current };
                  if (choice) next[key] = choice === "none" ? null : Number(choice);
                  else delete next[key];
                  return next;
                });
              }}>
                <option value="">Automatic match{reviewedVendors.get(key)?.vendor_match === "similar" ? ` · ${vendorNames.get(reviewedVendors.get(key)!.vendor_id!)}` : ""}</option><option value="none">No vendor</option>
                {preview.vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
              </select>
            </label><label>
              <span>Category for blank rows from {group.label}</span>
              <select disabled={Boolean(working)} value={Object.hasOwn(vendorCategories, key) ? vendorCategories[key] : ""} onChange={(event) => {
                const choice = event.target.value;
                setVendorCategories((current) => {
                  const next = { ...current };
                  if (choice) next[key] = choice;
                  else delete next[key];
                  return next;
                });
              }}>
                <option value="">Use file default</option>
                {categoryOptions.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label></div>)}
          </details>}
          {groups(reviewed, "category").some(([key]) => key) && <details>
            <summary>Correct category groups</summary>
            {groups(reviewed, "category").filter(([key]) => key).map(([key, group]) => <label key={key}>
              <span>{group.label} ({group.count} rows)</span>
              <select disabled={Boolean(working)} value={Object.hasOwn(categoryGroups, key) ? categoryGroups[key] : ""} onChange={(event) => {
                const choice = event.target.value;
                setCategoryGroups((current) => {
                  const next = { ...current };
                  if (choice) next[key] = choice;
                  else delete next[key];
                  return next;
                });
              }}>
                <option value="">Use category from file</option>
                {[...new Set([...categoryOptions, ...(Object.hasOwn(categoryGroups, key) ? [categoryGroups[key]] : [])])].map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>)}
          </details>}
        </div>}
        <button className="secondary-button" disabled={Boolean(working) || Boolean(missingRequired.length)} onClick={() => void reviewRows()}>
          {working === "review" ? "Resolving rows…" : reviewSignature || reviewed.length ? "Refresh row preview" : "Preview resolved rows"}
        </button>
        {!reviewCurrent && reviewed.length > 0 && <p role="status">Refresh the row preview to review your changes before importing.</p>}
        {reviewCurrent && <div className="settings-form">
          <div className="import-review-table"><table>
            <thead><tr><th>Row</th><th>Date</th><th>Amount</th>{expense && <th>Vendor</th>}<th>Category</th><th>Description / issues</th></tr></thead>
            <tbody>{reviewed.slice(page * 25, (page + 1) * 25).map((row) => <tr key={row.line}>
              <td>{row.line}</td><td>{row.date}</td><td>{row.amount}</td>
              {expense && <td>{row.vendor_id !== null ? vendorNames.get(row.vendor_id) : row.source_vendor ? `No linked vendor (${row.source_vendor})` : "No vendor"}
                {row.vendor_match === "similar" && <small className="import-vendor-note">Suggested from {row.source_vendor} · Change in vendor groups</small>}
                {row.vendor_match === "ambiguous" && <small className="import-vendor-note">Multiple matches · Choose in vendor groups</small>}
              </td>}
              <td><select aria-label={`Category for row ${row.line}`} value={rowCategories[row.line] ?? ""} disabled={Boolean(working)}
                onChange={(event) => {
                  const category = event.target.value;
                  setRowCategories((current) => {
                    const next = { ...current };
                    if (category) next[row.line] = category;
                    else delete next[row.line];
                    return next;
                  });
                }}>
                <option value="">{row.category} (automatic)</option>
                {[...new Set([...categoryOptions, ...Object.values(rowCategories), row.category])].filter(Boolean).map((category) => <option key={category}>{category}</option>)}
              </select></td><td>{row.error || row.description}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="import-controls">
            <button className="secondary-button" disabled={!page} onClick={() => setPage(page - 1)}>Previous rows</button>
            <span>{reviewed.length ? page * 25 + 1 : 0}–{Math.min((page + 1) * 25, reviewed.length)} of {reviewed.length} rows</span>
            <button className="secondary-button" disabled={(page + 1) * 25 >= reviewed.length} onClick={() => setPage(page + 1)}>Next rows</button>
          </div>
        </div>}
      </>}
      <div className="import-footer"><span>HustleNest will create a safety backup automatically.</span><button className="primary-button" disabled={Boolean(working) || Boolean(missingRequired.length) || (finance && (!reviewCurrent || !reviewed.length))} onClick={() => void runImport()}><Upload size={15} />{working === "import" ? "Backing up and importing…" : `Import ${importType}`}</button></div>
    </> : null}
    {result ? <div className="import-result"><div><strong>{result.imported_count}</strong><span>Imported</span></div><div><strong>{result.skipped_count}</strong><span>Skipped</span></div><div className={result.error_count ? "has-errors" : ""}><strong>{result.error_count}</strong><span>Errors</span></div><p className="import-safety-backup"><Check size={14} /> Pre-import backup created: <strong>{result.safety_backup}</strong></p>{result.errors.length || result.warnings.length ? <details><summary>Review import messages</summary><ul>{[...result.errors, ...result.warnings].map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>{result.messages_truncated ? <p>Only the first 100 messages of each type are shown.</p> : null}</details> : null}</div> : null}
  </article>;
}
