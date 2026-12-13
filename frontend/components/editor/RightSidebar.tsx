"use client";

import type { DocumentLayout, PageSizeName } from "@/lib/editor/paginated-types";

import type {ImportReport} from '@/lib/editor/docx/types';

interface InfoType {
  sizeLabel?:string;
  fileName?: string;
  fileType?: string;
  fileSize?: string;
  pageCount?: number;
  wordCount?: number;
  charCount?: number;
  modifiedAt?: string;
  createdAt?: string;
}

interface Props {
  info: InfoType;
  showRulers: boolean;
  showPageBreaks: boolean;
  spellCheck: boolean;
  onToggleRulers: () => void;
  onTogglePageBreaks: () => void;
  onToggleSpellCheck: () => void;
  layout: DocumentLayout;
  onLayoutChange: (layout: DocumentLayout) => void;
  mobileOpen?: boolean;
  onClose?: () => void;
  nativeLayout?: boolean;
  importReport?:ImportReport;
}

function Toggle({ on, onToggle,label }: { on: boolean; onToggle: () => void;label:string }) {
  return (
    <button
      onClick={onToggle}
      aria-label={label}
      title={label}
      aria-pressed={on}
      style={{
        width: 36, height: 20, borderRadius: 10, border: 'none',
        background: on ? 'var(--primary-teal)' : 'var(--border)',
        position: 'relative', cursor: 'pointer',
        transition: 'background 0.2s', flexShrink: 0,
        padding: 0,
      }}
    >
      <span style={{
        position: 'absolute', top: 3,
        left: on ? 19 : 3,
        width: 14, height: 14, borderRadius: '50%',
        background: 'white', transition: 'left 0.2s',
        display: 'block',
      }} />
    </button>
  );
}

function InfoRow({ label, value, badge }: { label: string; value: string | number; badge?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 12, gap: 8 }}>
      <span style={{ color: 'var(--text-secondary)', flexShrink: 0 }}>{label}</span>
      {badge ? (
        <span style={{ background: 'var(--primary-teal)', color: 'white', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 3 }}>{value}</span>
      ) : (
        <span style={{ color: 'var(--text-primary)', fontWeight: 500, minWidth: 0, overflowWrap: 'anywhere', textAlign: 'right' }}>{value}</span>
      )}
    </div>
  );
}

function OptionRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, fontSize: 13, gap: 12 }}>
      <span style={{ color: 'var(--text-secondary)', minWidth: 0 }}>{label}</span>
      <Toggle on={on} onToggle={onToggle} label={label}/>
    </div>
  );
}

export default function RightSidebar({ info, showRulers, showPageBreaks, spellCheck, onToggleRulers, onTogglePageBreaks, onToggleSpellCheck, layout, onLayoutChange, mobileOpen = false, onClose,nativeLayout=false,importReport }: Props) {
  const updateLayout = (patch: Partial<DocumentLayout>) => onLayoutChange({ ...layout, ...patch });
  const updateMargins = (side: keyof DocumentLayout["margins"], value: number) => onLayoutChange({ ...layout, margins: { ...layout.margins, [side]: value } });
  const fieldStyle = { width: "100%", boxSizing: "border-box" as const, border: "1px solid var(--border)", borderRadius: 5, padding: "5px 6px", fontSize: 11, color: "var(--text-primary)", background: "var(--bg-card)" };
  return (
    <>
      {mobileOpen && <div className="ed-sidebar-backdrop" onClick={onClose} />}
      <div
        className={`ed-sidebar ed-sidebar-right${mobileOpen ? " ed-sidebar-open" : ""}`}
        style={{
          width: 220, minWidth: 220, flexShrink: 0,
          background: 'var(--bg-card)', borderLeft: '1px solid var(--border)',
          overflowY: 'auto', padding: 16,
          fontFamily: "'Segoe UI', Arial, sans-serif",
        }}
      >
        <div className="ed-sidebar-mobile-header">
          <span>Document</span>
          <button
            type="button"
            className="ed-sidebar-close"
            aria-label="Close document information"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
          Document <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 400 }}>ⓘ</span>
        </div>
        <InfoRow label="File name" value={info?.fileName || '—'} />
        <InfoRow label="File type" value={info?.fileType || 'DOCX'} badge />
        <InfoRow label={info?.sizeLabel||'File size'} value={info?.fileSize || '—'} />
        <InfoRow label="Pages" value={info?.pageCount ?? 1} />
        <InfoRow label="Words" value={(info?.wordCount ?? 0).toLocaleString()} />
        <InfoRow label="Characters" value={(info?.charCount ?? 0).toLocaleString()} />
        <InfoRow label="Last modified" value={info?.modifiedAt || '—'} />
        <InfoRow label="Created" value={info?.createdAt || '—'} />
        {importReport&&<details className="zd-import-details"><summary>Import details{importReport.issues.length?` (${importReport.issues.length})`:''}</summary><p>{importReport.summary}</p><p>Original DOCX retained. Import: {importReport.parseMs.toFixed(1)} ms.</p>{importReport.issues.map((item,index)=><p key={index}><strong>{item.feature} ({item.count})</strong>: {item.message}</p>)}</details>}
        <div style={{ borderTop: '1px solid var(--border)', margin: '14px 0' }} />
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 12, display: 'flex', justifyContent: 'space-between' }}>
          Document options <span>∧</span>
        </div>
        <OptionRow label="Show rulers" on={showRulers} onToggle={onToggleRulers} />
        <OptionRow label="Show page breaks" on={showPageBreaks} onToggle={onTogglePageBreaks} />
        <OptionRow label="Spell check" on={spellCheck} onToggle={onToggleSpellCheck} />
        <div style={{ borderTop: '1px solid var(--border)', margin: '14px 0' }} />
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10 }}>Page layout</div>
        {nativeLayout?<p style={{fontSize:12,color:'var(--text-secondary)'}}>Use the Layout menu for section-aware page setup. Double-click a page header or footer to edit it. Multiple-column editing is not supported.</p>:<><label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
          Size
          <select value={layout.pageSize} onChange={(event) => updateLayout({ pageSize: event.target.value as PageSizeName })} style={fieldStyle}>
            {['A3', 'A4', 'A5', 'Letter', 'Legal', 'Custom'].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
          Orientation
          <select value={layout.orientation} onChange={(event) => updateLayout({ orientation: event.target.value as DocumentLayout['orientation'] })} style={fieldStyle}>
            <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
          </select>
        </label>
        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
          Columns
          <select value={layout.columns} onChange={(event) => updateLayout({ columns: Number(event.target.value) as 1 | 2 })} style={fieldStyle}>
            <option value="1">Single</option><option value="2">Two</option>
          </select>
        </label>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>Margins (px)</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 10 }}>
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => <label key={side} style={{ fontSize: 10, color: 'var(--text-muted)' }}>{side}<input type="number" min="0" max="300" value={layout.margins[side]} onChange={(event) => updateMargins(side, Number(event.target.value) || 0)} style={fieldStyle} /></label>)}
        </div>
        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>Header<input value={layout.headerText} onChange={(event) => updateLayout({ headerText: event.target.value })} placeholder="Optional header" style={fieldStyle} /></label>
        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>Footer<input value={layout.footerText} onChange={(event) => updateLayout({ footerText: event.target.value })} placeholder="Optional footer" style={fieldStyle} /></label>
        <OptionRow label="Page numbers" on={layout.showPageNumbers} onToggle={() => updateLayout({ showPageNumbers: !layout.showPageNumbers })} />
        </>}
      </div>
    </>
  );
}
