// Copyright (c) 2022 Cloudflare, Inc.
// Licensed under the APACHE LICENSE, VERSION 2.0 license found in the LICENSE file or at http://www.apache.org/licenses/LICENSE-2.0

import { ResourceValues } from './types';

function ResourceValueToString(value: ResourceValues, columnName?: string) {
  if (value == null) return 'null';
  
  // Handle boolean values with visual badges
  if (typeof value === 'boolean') {
    const badgeClass = value ? 'badge-true' : 'badge-false';
    const badgeText = value ? 'true' : 'false';
    return `<span class="${badgeClass}">${badgeText}</span>`;
  }
  
  // Handle arrays and objects
  if (typeof value === 'object') {
    return escapeHtml(JSON.stringify(value));
  }
  
  const stringValue = value.toString();
  
  // Special handling for assets column - format JSON array nicely
  if (columnName === 'assets' && stringValue && stringValue.startsWith('[')) {
    try {
      const assetArray = JSON.parse(stringValue);
      if (Array.isArray(assetArray) && assetArray.length > 0) {
        const badge = `<span style="background: rgba(0, 113, 227, 0.1); color: #0071e3; padding: 2px 8px; border-radius: 8px; font-size: 11px; font-weight: 600; margin-right: 4px;">${assetArray.length} file${assetArray.length > 1 ? 's' : ''}</span>`;
        const list = assetArray.slice(0, 3).map(path => escapeHtml(path)).join(', ');
        const more = assetArray.length > 3 ? ` ... +${assetArray.length - 3} more` : '';
        return `${badge}<span style="font-size: 12px; color: #666;">${list}${more}</span>`;
      }
    } catch (e) {
      // Fall through to default handling if JSON parse fails
    }
  }
  
  // Special handling for script_content column
  if (columnName === 'script_content' && stringValue.length > 100) {
    const truncated = stringValue.substring(0, 100) + '...';
    const escapedFull = escapeHtml(stringValue);
    // Store the original unescaped content in a data attribute using base64
    const base64Content = btoa(unescape(encodeURIComponent(stringValue)));
    return `<div class="script-container">
      <div class="script-preview" title="Click to view full script" data-script="${base64Content}" onclick="openScriptModal(this)" style="cursor: pointer;">${escapeHtml(truncated)}</div>
      <button class="copy-btn" data-script="${base64Content}" onclick="copyScriptContent(this)" title="Copy full script">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
      </button>
    </div>`;
  }
  
  // HTML escape all content to prevent rendering issues
  return escapeHtml(stringValue);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function BuildTable(name: string, dataRows: Record<string, string | number | boolean | null | any[] | Record<string, any>>[] | undefined): string {
  const container = (value: string, isHtml: boolean = false) => 
    `<div class="dataContainer"><h3>${name}</h3>${isHtml ? value : ResourceValueToString(value)}</div>`;
  if (!dataRows?.length) {
    return container('no data', false);
  }
  
  // Get all columns from the first row
  let columns = Object.keys(dataRows[0]);
  
  // Define priority columns for worker scripts (if present)
  const priorityColumns = ['id', 'has_assets', 'has_modules', 'deployment_id', 'compatibility_date', 'created_on', 'modified_on'];
  const lowPriorityColumns = ['etag', 'tag', 'startup_time_ms'];
  
  // Reorder columns: priority first, then others, then low priority
  if (columns.includes('id') || columns.includes('has_assets')) {
    const priority = priorityColumns.filter(col => columns.includes(col));
    const normal = columns.filter(col => !priorityColumns.includes(col) && !lowPriorityColumns.includes(col));
    const low = lowPriorityColumns.filter(col => columns.includes(col));
    columns = [...priority, ...normal, ...low];
  }
  
  const makeColumnsHead = (values: ResourceValues[]) => values.map((value) => `<th>${ResourceValueToString(value)}</th>`).join('');
  const makeColumnsData = (row: Record<string, ResourceValues>) => 
    columns.map((columnName) => `<td>${ResourceValueToString(row[columnName], columnName)}</td>`).join('');
  const table = `<table class="dataTable">${[
    `<tr>${makeColumnsHead(columns)}</tr>`,
    dataRows.map((row) => `<tr>${makeColumnsData(row)}</tr>`).join(''),
  ].join('')}</table>`;
  return container(table, true);
}

export const CSS = `
:root {
  --apple-bg: #f5f5f7;
  --apple-white: #ffffff;
  --apple-black: #1d1d1f;
  --apple-gray: #86868b;
  --apple-light-gray: #f5f5f7;
  --apple-blue: #0071e3;
  --apple-blue-hover: #0077ed;
  --apple-green: #30d158;
  --apple-border: rgba(0, 0, 0, 0.1);
  --apple-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
  --apple-shadow-hover: 0 8px 30px rgba(0, 0, 0, 0.12);
}

* {
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', sans-serif;
  font-weight: 400;
  background: #ffffff;
  color: var(--apple-black);
  margin: 0;
  padding: 40px 20px;
  line-height: 1.47059;
  max-width: 980px;
  margin: 0 auto;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

h1, h2, h3, h4, h5, h6 {
  font-weight: 600;
  color: var(--apple-black);
  letter-spacing: -0.015em;
}

.header {
  text-align: center;
  padding: 40px 0 60px;
  margin-bottom: 40px;
}

.header h1 {
  font-size: 3.5rem;
  font-weight: 700;
  margin: 0 0 12px 0;
  background: linear-gradient(90deg, #1d1d1f 0%, #424245 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  letter-spacing: -0.03em;
}

.header p {
  font-size: 1.25rem;
  color: var(--apple-gray);
  margin: 0;
  font-weight: 400;
}

.apple-logo {
  font-size: 2.5rem;
  margin-bottom: 20px;
  opacity: 0.9;
}

hr.solid {
  border: none;
  border-top: 1px solid var(--apple-border);
  margin: 40px 0;
}

.dataContainer {
  padding: 30px;
  max-width: 100%;
  background: rgba(255, 255, 255, 0.7);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--apple-border);
  border-radius: 18px;
  box-shadow: var(--apple-shadow);
  margin-bottom: 24px;
  overflow-x: auto;
}

.dataContainer h3 {
  margin-top: 0;
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.015em;
}

.dataTable {
  border-collapse: separate;
  border-spacing: 0;
  width: 100%;
  border: 1px solid var(--apple-border);
  border-radius: 12px;
  overflow: hidden;
  background: var(--apple-white);
}

.dataTable td, .dataTable th {
  border-right: 1px solid var(--apple-border);
  border-bottom: 1px solid var(--apple-border);
  padding: 12px 16px;
  text-align: left;
  max-width: 300px;
  font-size: 14px;
  word-wrap: break-word;
  overflow-wrap: break-word;
  vertical-align: top;
}

/* Allow wrapping for better readability */
.dataTable td {
  white-space: pre-wrap;
}

/* Keep headers on one line */
.dataTable th {
  white-space: nowrap;
}

/* Boolean badges */
.badge-true, .badge-false {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.badge-true {
  background-color: rgba(52, 199, 89, 0.15);
  color: #2d7a3f;
  border: 1px solid rgba(52, 199, 89, 0.3);
}

.badge-false {
  background-color: rgba(142, 142, 147, 0.15);
  color: #666;
  border: 1px solid rgba(142, 142, 147, 0.3);
}

.script-container {
  display: flex;
  align-items: center;
  gap: 8px;
}

.script-preview {
  font-family: 'SF Mono', Monaco, Menlo, monospace;
  font-size: 12px;
  background-color: var(--apple-light-gray);
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid var(--apple-border);
  cursor: help;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.copy-btn {
  background: var(--apple-blue);
  color: white;
  border: none;
  border-radius: 6px;
  padding: 6px 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.copy-btn:hover {
  background: var(--apple-blue-hover);
  transform: scale(1.05);
}

.copy-btn:active {
  transform: scale(0.95);
}

.copy-btn.copied {
  background: var(--apple-green);
}

.copy-btn svg {
  display: block;
}

.dataTable td:last-child, .dataTable th:last-child {
  border-right: none;
}

.dataTable tr:last-child td {
  border-bottom: none;
}

.dataTable tr:nth-child(even) { 
  background-color: rgba(245, 245, 247, 0.5);
}

.dataTable tr:hover { 
  background-color: rgba(0, 113, 227, 0.08);
  transition: background-color 0.2s ease;
}

.dataTable th {
  background-color: var(--apple-light-gray);
  color: var(--apple-black);
  font-weight: 600;
  border-bottom: 1px solid var(--apple-border);
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.form-container {
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--apple-border);
  border-radius: 20px;
  box-shadow: var(--apple-shadow);
  padding: 48px;
  margin-bottom: 24px;
  transition: box-shadow 0.3s ease;
}

.form-container:hover {
  box-shadow: var(--apple-shadow-hover);
}

.form-container h3 {
  margin-top: 0;
  font-size: 1.8rem;
  font-weight: 600;
  margin-bottom: 32px;
  letter-spacing: -0.02em;
}

.form-group {
  margin-bottom: 24px;
}

.form-group label {
  display: block;
  margin-bottom: 10px;
  font-weight: 600;
  color: var(--apple-black);
  font-size: 14px;
  letter-spacing: -0.01em;
}

.form-group input, .form-group textarea {
  width: 100%;
  padding: 14px 16px;
  border: 1px solid var(--apple-border);
  border-radius: 12px;
  font-size: 17px;
  font-family: inherit;
  background: var(--apple-white);
  color: var(--apple-black);
  transition: all 0.2s ease;
  -webkit-appearance: none;
}

.form-group input:focus, .form-group textarea:focus {
  outline: none;
  border-color: var(--apple-blue);
  box-shadow: 0 0 0 4px rgba(0, 113, 227, 0.1);
}

.form-group textarea {
  resize: vertical;
  min-height: 120px;
  font-family: 'SF Mono', Monaco, Menlo, monospace;
  line-height: 1.5;
  font-size: 14px;
}

.form-group small {
  color: var(--apple-gray);
  font-size: 13px;
  margin-left: 4px;
  font-weight: 400;
}

.btn {
  padding: 14px 28px;
  background: var(--apple-blue);
  color: white;
  border: none;
  border-radius: 980px;
  font-weight: 500;
  cursor: pointer;
  font-size: 17px;
  transition: all 0.2s ease;
  -webkit-appearance: none;
  letter-spacing: -0.01em;
}

.btn:hover {
  background: var(--apple-blue-hover);
  transform: scale(1.02);
}

.btn:active {
  transform: scale(0.98);
}

.btn-success {
  background: var(--apple-green);
}

.btn-success:hover {
  background: #28c74e;
}

.btn-danger {
  background: #ff3b30;
}

.btn-danger:hover {
  background: #ff2d20;
}

.response-success {
  background: linear-gradient(135deg, #30d158 0%, #28c74e 100%);
  color: white;
  padding: 32px;
  border-radius: 16px;
  box-shadow: 0 8px 24px rgba(48, 209, 88, 0.25);
  margin-top: 24px;
  animation: slideIn 0.3s ease;
}

.response-error {
  background: linear-gradient(135deg, #ff3b30 0%, #ff2d20 100%);
  color: white;
  padding: 32px;
  border-radius: 16px;
  box-shadow: 0 8px 24px rgba(255, 59, 48, 0.25);
  margin-top: 24px;
  animation: slideIn 0.3s ease;
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.response-success h3, .response-error h3 {
  margin-top: 0;
  font-weight: 600;
  font-size: 1.5rem;
  letter-spacing: -0.02em;
}

.response-success a {
  color: white;
  text-decoration: underline;
  font-weight: 500;
}

.response-success p, .response-error p {
  font-size: 15px;
  line-height: 1.5;
}

.status-check {
  background: rgba(0, 113, 227, 0.1);
  color: var(--apple-blue);
  padding: 20px;
  border: 1px solid rgba(0, 113, 227, 0.2);
  border-radius: 12px;
  margin-top: 20px;
}

.status-check.active {
  background: rgba(48, 209, 88, 0.1);
  color: var(--apple-green);
  border-color: rgba(48, 209, 88, 0.2);
}

.status-check.pending {
  background: rgba(255, 159, 10, 0.1);
  color: #ff9f0a;
  border-color: rgba(255, 159, 10, 0.2);
}

.status-check.error {
  background: rgba(255, 59, 48, 0.1);
  color: #ff3b30;
  border-color: rgba(255, 59, 48, 0.2);
}

.status-check .status-details {
  margin-top: 12px;
  font-size: 13px;
  font-family: 'SF Mono', Monaco, Menlo, monospace;
  opacity: 0.8;
}

.file-input-wrapper {
  position: relative;
  display: inline-block;
  width: 100%;
}

.file-input-wrapper input[type="file"] {
  position: absolute;
  left: -9999px;
  opacity: 0;
}

.file-input-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 14px 24px;
  background: var(--apple-blue);
  color: white;
  border-radius: 980px;
  font-weight: 500;
  cursor: pointer;
  font-size: 15px;
  transition: all 0.2s ease;
  -webkit-appearance: none;
  letter-spacing: -0.01em;
  box-shadow: 0 2px 8px rgba(0, 113, 227, 0.2);
}

.file-input-label:hover {
  background: var(--apple-blue-hover);
  transform: scale(1.02);
  box-shadow: 0 4px 12px rgba(0, 113, 227, 0.3);
}

.file-input-label:active {
  transform: scale(0.98);
}

.file-input-label svg {
  width: 18px;
  height: 18px;
}

/* Script Modal */
.script-modal {
  display: none;
  position: fixed;
  z-index: 1000;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  align-items: center;
  justify-content: center;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.script-modal-content {
  background-color: var(--apple-white);
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  width: 90%;
  max-width: 900px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  animation: slideIn 0.3s ease;
}

@keyframes slideIn {
  from {
    transform: translateY(-20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.script-modal-header {
  padding: 24px 28px;
  border-bottom: 1px solid var(--apple-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: var(--apple-light-gray);
  border-radius: 16px 16px 0 0;
}

.script-modal-header h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--apple-black);
  letter-spacing: -0.02em;
}

.script-modal-close {
  background: none;
  border: none;
  font-size: 32px;
  color: var(--apple-gray);
  cursor: pointer;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.2s ease;
}

.script-modal-close:hover {
  background-color: rgba(0, 0, 0, 0.05);
  color: var(--apple-black);
}

.script-modal-body {
  padding: 24px 28px;
  overflow-y: auto;
  flex: 1;
  min-height: 300px;
}

.script-modal-body pre {
  margin: 0;
  font-family: 'SF Mono', Monaco, Menlo, 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  color: var(--apple-black);
  white-space: pre-wrap;
  word-wrap: break-word;
  background-color: var(--apple-light-gray);
  padding: 20px;
  border-radius: 8px;
  border: 1px solid var(--apple-border);
}

.script-modal-footer {
  padding: 20px 28px;
  border-top: 1px solid var(--apple-border);
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  background-color: var(--apple-bg);
  border-radius: 0 0 16px 16px;
}

.btn-primary, .btn-secondary {
  padding: 10px 24px;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
  letter-spacing: -0.01em;
}

.btn-primary {
  background-color: var(--apple-blue);
  color: white;
  box-shadow: 0 2px 8px rgba(0, 113, 227, 0.3);
}

.btn-primary:hover {
  background-color: var(--apple-blue-hover);
  transform: scale(1.02);
  box-shadow: 0 4px 12px rgba(0, 113, 227, 0.4);
}

.btn-secondary {
  background-color: var(--apple-light-gray);
  color: var(--apple-black);
  border: 1px solid var(--apple-border);
}

.btn-secondary:hover {
  background-color: var(--apple-border);
  transform: scale(1.02);
}

.btn-primary:active, .btn-secondary:active {
  transform: scale(0.98);
}
`;

export const renderPage = (body: string, options?: { appsDomain?: string }) => `
<!DOCTYPE html><html>
<head>
  <title>Demoflair - Workers for Platforms Demo</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22></text></svg>">
  <style>${CSS}</style>
</head>
<body>
${body}

<!-- Script Modal -->
<div id="scriptModal" class="script-modal">
  <div class="script-modal-content">
    <div class="script-modal-header">
      <h3>Script Content</h3>
      <button class="script-modal-close" onclick="closeScriptModal()">&times;</button>
    </div>
    <div class="script-modal-body">
      <pre id="scriptModalContent"></pre>
    </div>
    <div class="script-modal-footer">
      <button class="btn-secondary" onclick="closeScriptModal()">Close</button>
      <button class="btn-primary" onclick="copyModalScript(event)">Copy to Clipboard</button>
    </div>
  </div>
</div>

<script>
  window.APPS_DOMAIN = '${options?.appsDomain || 'workersforplatforms.demoflair.com'}';
  
  function openScriptModal(element) {
    const base64Content = element.getAttribute('data-script');
    const content = decodeURIComponent(escape(atob(base64Content)));
    
    document.getElementById('scriptModalContent').textContent = content;
    document.getElementById('scriptModal').style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }
  
  function closeScriptModal() {
    document.getElementById('scriptModal').style.display = 'none';
    document.body.style.overflow = 'auto';
  }
  
  function copyModalScript(event) {
    const content = document.getElementById('scriptModalContent').textContent;
    
    navigator.clipboard.writeText(content).then(() => {
      const btn = event.target;
      const originalText = btn.textContent;
      btn.textContent = '✓ Copied!';
      btn.style.backgroundColor = 'var(--apple-green)';
      
      setTimeout(() => {
        btn.textContent = originalText;
        btn.style.backgroundColor = '';
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy:', err);
      alert('Failed to copy to clipboard');
    });
  }
  
  // Close modal when clicking outside
  document.addEventListener('click', function(event) {
    const modal = document.getElementById('scriptModal');
    if (event.target === modal) {
      closeScriptModal();
    }
  });
  
  // Close modal with Escape key
  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
      closeScriptModal();
    }
  });
  
  function copyScriptContent(button) {
    // Get the base64 encoded content from the data attribute and decode it
    const base64Content = button.getAttribute('data-script');
    const content = decodeURIComponent(escape(atob(base64Content)));
    
    navigator.clipboard.writeText(content).then(() => {
      const originalHTML = button.innerHTML;
      button.classList.add('copied');
      button.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
      
      setTimeout(() => {
        button.classList.remove('copied');
        button.innerHTML = originalHTML;
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy:', err);
      alert('Failed to copy to clipboard');
    });
  }
</script>
</body>
</html>
`;


export const BuildWebsitePage = `
<div class="form-container">
  <form id="projectForm">
    <div class="form-group">
      <label for="projectName">Website Name</label>
      <input type="text" id="projectName" required placeholder="mycustomerapp" oninput="document.getElementById('subdomain').value = this.value.toLowerCase().replace(/[^a-z0-9\\s-]/g, '').replace(/\\s+/g, '-').replace(/^-+|-+$/g, '')">
    </div>
    
    <div class="form-group">
      <label for="subdomain">Your URL</label>
      <div id="urlPreview" style="display: flex; align-items: center; gap: 8px;">
        <input type="text" id="subdomain" required placeholder="mycustomerapp" pattern="[a-z0-9-]+" title="Only lowercase letters, numbers, and hyphens" style="flex: 1;">
        <span id="domainSuffix" style="font-size: 17px; font-weight: 500; color: var(--apple-gray);">.workersforplatforms.demoflair.com</span>
      </div>
      <small>This will be your website's address</small>
    </div>
    
    <div class="form-group">
      <label>📁 Static Assets (Optional)</label>
      <div class="file-input-wrapper">
        <input type="file" id="assetFolder" webkitdirectory directory multiple>
        <label for="assetFolder" class="file-input-label">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          Choose Folder
        </label>
      </div>
      <small>Select a folder containing HTML, CSS, images, etc. to deploy as static assets</small>
      <div id="fileList" style="margin-top: 12px; font-size: 13px; color: var(--apple-gray);"></div>
    </div>
    
    <div class="form-group">
      <label for="scriptContent">Website Code (Worker Script)</label>
      <textarea id="scriptContent" name="scriptContent" rows="18" required>
export default {
  async fetch(request, env) {
    // This Worker serves static assets uploaded to your binding (env.ASSETS)
    // Cloudflare will automatically return the correct file or a 404 if not found
    return env.ASSETS.fetch(request);
  },
};
</textarea>
    </div>
    
    <button type="submit" class="btn" style="width: 100%; padding: 16px;">Deploy</button>
  </form>

  <div id="projectResponse"></div>
</div>

<script>
// Set up event listeners when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
  let selectedFiles = [];
  
  // Set the correct domain suffix based on configuration
  const appsDomain = window.APPS_DOMAIN;
  const domainSuffix = document.getElementById('domainSuffix');
  if (domainSuffix && appsDomain) {
    domainSuffix.textContent = '.' + appsDomain;
  }
  
  // Handle folder selection
  const assetFolder = document.getElementById('assetFolder');
  const fileList = document.getElementById('fileList');
  const fileLabel = document.querySelector('.file-input-label');
  
  if (assetFolder) {
    assetFolder.addEventListener('change', function(e) {
      const files = Array.from(e.target.files);
      selectedFiles = files;
      
      if (files.length > 0) {
        // Update button text
        if (fileLabel) {
          fileLabel.innerHTML = \`
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            \${files.length} File\${files.length > 1 ? 's' : ''} Selected
          \`;
          fileLabel.style.background = 'var(--apple-green)';
        }
        
        fileList.innerHTML = \`<strong>Selected files:</strong><br>\` + 
          files.slice(0, 10).map(f => f.webkitRelativePath || f.name).join('<br>') +
          (files.length > 10 ? '<br>... and ' + (files.length - 10) + ' more' : '');
      } else {
        // Reset button
        if (fileLabel) {
          fileLabel.innerHTML = \`
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            Choose Folder
          \`;
          fileLabel.style.background = 'var(--apple-blue)';
        }
        fileList.innerHTML = '';
      }
    });
  }
  
  // Helper function to read file as base64
  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1]; // Remove data:...;base64, prefix
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  
  // Form submission
  const projectForm = document.getElementById('projectForm');
  if (projectForm) {
    projectForm.addEventListener('submit', async function(e) {
      e.preventDefault();
      
      const projectName = document.getElementById('projectName').value;
      const subdomain = document.getElementById('subdomain').value;
      const scriptContent = document.getElementById('scriptContent').value;
      const responseDiv = document.getElementById('projectResponse');
      const submitButton = document.querySelector('button[type="submit"]');
      
      submitButton.textContent = 'Creating...';
      submitButton.disabled = true;
      
      try {
        let assets = [];
        
        // Process asset files if any were selected
        if (selectedFiles.length > 0) {
          submitButton.textContent = 'Processing assets...';
          
          for (const file of selectedFiles) {
            const base64Content = await readFileAsBase64(file);
            const path = '/' + (file.webkitRelativePath || file.name).replace(/^[^/]+\\//, '');
            
            assets.push({
              path: path,
              content: base64Content,
              size: file.size
            });
          }
        }
        
        submitButton.textContent = 'Deploying...';
        
        const response = await fetch('/projects', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: projectName,
            subdomain: subdomain,
            script_content: scriptContent,
            assets: assets.length > 0 ? assets : undefined
          })
        });
        
        const result = await response.text();
        
        if (response.ok) {
          const appsDomain = window.APPS_DOMAIN;
          let finalUrl;
          let urlDisplay;
          
          if (appsDomain) {
            finalUrl = \`https://\${subdomain}.\${appsDomain}\`;
            urlDisplay = \`\${subdomain}.\${appsDomain}\`;
          } else {
            finalUrl = \`/\${subdomain}\`;
            urlDisplay = \`\${window.location.hostname}/\${subdomain}\`;
          }
          
          const assetsInfo = assets.length > 0 ? \`<p>With \${assets.length} static asset(s) deployed!</p>\` : '';
          
          responseDiv.innerHTML = \`
            <div class="response-success">
              <h3>Your website is ready.</h3>
              <p>"\${projectName}" is now live at:</p>
              <p style="font-size: 19px; font-weight: 600; margin: 16px 0;"><a href="\${finalUrl}" target="_blank" style="color: white; text-decoration: underline;">\${urlDisplay}</a></p>
              \${assetsInfo}
            </div>
          \`;
          
          submitButton.textContent = 'Deploy';
          submitButton.disabled = false;
          
        } else {
          responseDiv.innerHTML = \`
            <div class="response-error">
              <h3>Error Creating Website</h3>
              <p>\${result}</p>
            </div>
          \`;
          submitButton.textContent = 'Deploy';
          submitButton.disabled = false;
        }
      } catch (error) {
        responseDiv.innerHTML = \`
          <div class="response-error">
            <h3>Error</h3>
            <p>Failed to create website: \${error.message}</p>
          </div>
        \`;
        submitButton.textContent = 'Deploy';
        submitButton.disabled = false;
      }
    });
  }
});
</script>
`;
