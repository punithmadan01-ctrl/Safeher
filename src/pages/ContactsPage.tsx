import { CheckCircle2, Edit2, Mail, Plus, Send, Shield, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { apiFetch } from '../lib/api.ts';
import { buildSmsHref } from '../lib/format.ts';
import type { EmergencyContact } from '../types.ts';

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  relationship: 'Mother',
  priority: 1,
  isPrimary: false,
};

export function ContactsPage() {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [maxContacts, setMaxContacts] = useState(5);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadContacts() {
    try {
      const res = await apiFetch<{ contacts: EmergencyContact[]; maxContacts: number }>('/api/contacts');
      setContacts(res.contacts);
      setMaxContacts(res.maxContacts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load contacts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadContacts();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      if (editingId) {
        await apiFetch(`/api/contacts/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        setNotice('Emergency contact updated.');
      } else {
        await apiFetch('/api/contacts', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setNotice('Emergency contact added.');
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      setShowForm(false);
      await loadContacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    }
  }

  function startEdit(c: EmergencyContact) {
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      relationship: c.relationship,
      priority: c.priority,
      isPrimary: c.isPrimary,
    });
    setEditingId(c.id);
    setShowForm(true);
    setError('');
    setNotice('');
  }

  async function handleDelete(id: string) {
    setError('');
    try {
      await apiFetch(`/api/contacts/${id}`, { method: 'DELETE' });
      setNotice('Contact removed.');
      await loadContacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete contact.');
    }
  }

  async function handleVerify(id: string) {
    setError('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/contacts/${id}/verify`, { method: 'POST' });
      setNotice(res.message);
      await loadContacts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  }

  async function handleTest(id: string) {
    setError('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/contacts/${id}/test`, { method: 'POST' });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test alert failed.');
    }
  }

  return (
    <AppShell
      title="Emergency Contacts"
      breadcrumb={`SafeHer / ${contacts.length} of ${maxContacts} configured`}
      actions={
        <button
          type="button"
          disabled={!showForm && contacts.length >= maxContacts}
          onClick={() => {
            setEditingId(null);
            setForm(EMPTY_FORM);
            setShowForm((v) => !v);
          }}
          className="px-3.5 py-2 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Plus size={15} />
          Add Contact
        </button>
      }
    >
      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}
      {notice && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#F1EEF9] border border-[#D8D3E8] text-sm text-[#17152B]">{notice}</div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="mb-6 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#17152B]">
            {editingId ? 'Edit Emergency Contact' : 'Add Trusted Contact'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Contact Name *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Mobile Number *</span>
              <input
                type="tel"
                required
                placeholder="+91 9845111222"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Email (Optional)</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Relationship</span>
              <select
                value={form.relationship}
                onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm bg-white"
              >
                <option>Mother</option>
                <option>Father</option>
                <option>Sister</option>
                <option>Brother</option>
                <option>Spouse / Partner</option>
                <option>Friend</option>
                <option>Guardian</option>
                <option>Other</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Priority (1 = Highest)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-[#17152B] pt-7 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPrimary}
                onChange={(e) => setForm({ ...form, isPrimary: e.target.checked })}
                className="accent-[#6C3CE9]"
              />
              Set as Primary Contact
            </label>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer"
            >
              {editingId ? 'Save Changes' : 'Save Contact'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 rounded-lg border border-[#D8D3E8] text-sm text-[#4A4665] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="bg-white border border-[#E5E2F0] rounded-xl p-10 text-center text-sm text-[#645E80]">
          Loading contacts...
        </div>
      ) : contacts.length === 0 ? (
        <div className="bg-white border border-[#E5E2F0] rounded-xl p-12 text-center">
          <Shield size={28} className="text-[#8B85A3] mx-auto mb-3" />
          <h3 className="text-base font-bold text-[#17152B]">No emergency contacts added yet</h3>
          <p className="text-sm text-[#645E80] mt-1 max-w-md mx-auto">
            Add at least one trusted family member or friend so SafeHer can prepare emergency notifications and quick SMS/call fallbacks.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {contacts.map((c) => (
            <div key={c.id} className="bg-white border border-[#E5E2F0] rounded-xl p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#17152B]">{c.name}</h3>
                    <p className="text-xs text-[#645E80] mt-0.5">
                      {c.relationship} · Priority {c.priority}
                      {c.isPrimary ? ' · Primary Guardian' : ''}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      c.verificationStatus === 'verified' ? 'text-[#16A34A]' : 'text-[#D97706]'
                    }`}
                  >
                    {c.verificationStatus === 'verified' ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <div className="mt-4 space-y-1 text-xs text-[#4A4665] font-mono">
                  <p>{c.phone}</p>
                  {c.email && (
                    <p className="inline-flex items-center gap-1.5">
                      <Mail size={12} /> {c.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#F0EDF8] flex flex-wrap items-center gap-2">
                {c.verificationStatus !== 'verified' && (
                  <button
                    type="button"
                    onClick={() => handleVerify(c.id)}
                    className="px-3 py-1.5 rounded-md bg-[#16A34A]/10 text-[#16A34A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 size={13} /> Verify
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleTest(c.id)}
                  className="px-3 py-1.5 rounded-md border border-[#D8D3E8] text-[#17152B] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#F7F5FC] cursor-pointer"
                >
                  <Send size={13} /> Test Alert
                </button>
                <a
                  href={buildSmsHref(c.phone, 'SafeHer test check: you are saved as my emergency contact.')}
                  className="px-3 py-1.5 rounded-md border border-[#D8D3E8] text-[#17152B] text-xs font-medium hover:bg-[#F7F5FC]"
                >
                  SMS
                </a>
                <button
                  type="button"
                  onClick={() => startEdit(c)}
                  className="px-3 py-1.5 rounded-md border border-[#D8D3E8] text-[#4A4665] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#F7F5FC] cursor-pointer"
                >
                  <Edit2 size={13} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  className="px-3 py-1.5 rounded-md border border-red-200 text-[#E53935] text-xs font-medium inline-flex items-center gap-1 hover:bg-red-50 cursor-pointer ml-auto"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
