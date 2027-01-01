import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Search, Edit2, Trash2, Clock, Download, FolderKanban, Tag } from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { formatDate } from '../../utils/tenant';
import Modal from '../../components/Modal';
import StatCard from '../../components/StatCard';
import LoadingScreen from '../../components/LoadingScreen';

function DocumentsPage() {
  const { branding, subdomain } = useTenantTheme();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings:update');

  const [documents, setDocuments] = useState([]);
  const [stats, setStats] = useState({ total: 0, categories: [] });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'policy', contentSummary: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (category) params.category = category;
      const [res, statsRes] = await Promise.all([
        api.get('/documents', { params }),
        api.get('/documents/stats').catch(() => null),
      ]);
      setDocuments(res.data.data || []);
      if (statsRes?.data?.data) {
        setStats(statsRes.data.data);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, category]);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    const set = new Set(documents.map((d) => d.category).filter(Boolean));
    return Array.from(set).sort();
  }, [documents]);

  const openCreate = () => {
    setEditing(null);
    setForm({ title: '', category: 'policy', contentSummary: '' });
    setModalOpen(true);
  };

  const openEdit = (doc) => {
    setEditing(doc);
    setForm({
      title: doc.title,
      category: doc.category || 'general',
      contentSummary: doc.contentSummary || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editing) {
        await api.patch(`/documents/${editing.id}`, form);
        setNotice(`Updated document "${form.title}".`);
      } else {
        await api.post('/documents', form);
        setNotice(`Created document "${form.title}".`);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = async () => {
    setError('');
    try {
      const params = {};
      if (category) params.category = category;
      const res = await api.get('/documents/export', { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `documents-${subdomain}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"?`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/documents/${doc.id}`);
      setNotice(`Deleted "${doc.title}".`);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>{branding.companyName} — Document Vault</h1>
          <p className="muted-text">
            Confidential company knowledge base isolated inside <code>tenant_{subdomain.replace(/-/g, '_')}</code>.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <Download size={16} /> Export CSV
          </button>
          {canManage && (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} /> New Document
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="stats-grid">
        <StatCard icon={FileText} label="Total Documents" value={stats.total} helper="Isolated knowledge base" accent />
        <StatCard icon={FolderKanban} label="Categories" value={stats.categories.length} helper="Active document groups" />
        <StatCard
          icon={Tag}
          label="Top Category"
          value={stats.categories[0] ? stats.categories[0].category : '—'}
          helper={stats.categories[0] ? `${stats.categories[0].count} document(s)` : 'No documents yet'}
        />
      </div>

      {stats.categories.length > 0 && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${category === '' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setCategory('')}
          >
            All ({stats.total})
          </button>
          {stats.categories.map((c) => (
            <button
              key={c.category}
              type="button"
              className={`btn btn-sm ${category === c.category ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setCategory(c.category)}
            >
              {c.category} ({c.count})
            </button>
          ))}
        </div>
      )}

      <article className="card">
        <div className="filter-bar">
          <div className="input-icon-wrap filter-search">
            <Search size={16} className="input-icon" />
            <input
              placeholder="Search titles, summaries, or categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <LoadingScreen message="Loading company documents..." />
        ) : documents.length === 0 ? (
          <div className="empty-state">
            <FileText size={34} className="icon-primary" />
            <h3>No Documents Found</h3>
            <p className="muted-text text-sm">Add internal policies, SOPs, or runbooks for this tenant.</p>
          </div>
        ) : (
          <div className="entity-grid">
            {documents.map((doc) => (
              <article key={doc.id} className="entity-card doc-card">
                <div className="doc-card-top">
                  <div className="doc-icon-box">
                    <FileText size={20} />
                  </div>
                  <span className="role-chip">{doc.category || 'general'}</span>
                </div>
                <h3>{doc.title}</h3>
                <p className="muted-text text-sm doc-summary">
                  {doc.contentSummary || 'No summary provided.'}
                </p>
                <div className="doc-footer">
                  <span className="muted-text text-sm doc-date">
                    <Clock size={13} /> {formatDate(doc.createdAt)}
                  </span>
                  {canManage && (
                    <div className="action-row">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Edit document"
                        onClick={() => openEdit(doc)}
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-danger"
                        title="Delete document"
                        onClick={() => handleDelete(doc)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </article>

      <Modal
        open={modalOpen}
        title={editing ? `Edit Document` : `Create Document in ${branding.companyName}`}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="modal-form">
          <div className="form-group">
            <label>Title</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="policy">Policy</option>
              <option value="engineering">Engineering</option>
              <option value="compliance">Compliance</option>
              <option value="operations">Operations</option>
              <option value="devops">DevOps</option>
              <option value="product">Product</option>
              <option value="legal">Legal</option>
              <option value="general">General</option>
            </select>
          </div>
          <div className="form-group">
            <label>Summary</label>
            <textarea
              rows={4}
              placeholder="Brief overview of this internal document..."
              value={form.contentSummary}
              onChange={(e) => setForm({ ...form, contentSummary: e.target.value })}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Document'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default DocumentsPage;
