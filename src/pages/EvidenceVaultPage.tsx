import { Download, FileText, Image, Lock, Mic, Square, Trash2, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { apiFetch, getStoredToken } from '../lib/api.ts';
import { formatDateTime, getBrowserPosition } from '../lib/format.ts';
import type { EvidenceVaultItem } from '../types.ts';

export function EvidenceVaultPage() {
  const [items, setItems] = useState<EvidenceVaultItem[]>([]);
  const [title, setTitle] = useState('');
  const [incidentCode, setIncidentCode] = useState('');
  const [notes, setNotes] = useState('');
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [pendingUpload, setPendingUpload] = useState<{
    mediaType: 'audio' | 'photo' | 'document';
    fileName: string;
    mimeType: string;
    dataBase64: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  async function loadVault() {
    try {
      const res = await apiFetch<{ items: EvidenceVaultItem[] }>('/api/vault');
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vault.');
    }
  }

  useEffect(() => {
    void loadVault();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      mediaRecorderRef.current?.stop();
    };
  }, []);

  async function startRecording() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size > 3 * 1024 * 1024) {
          setError('Recording exceeds 3 MB limit. Please record a shorter clip.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setPendingUpload({
              mediaType: 'audio',
              fileName: `safeher-audio-${Date.now()}.webm`,
              mimeType: blob.type || 'audio/webm',
              dataBase64: reader.result,
            });
            setNotice('Audio recording ready. Confirm consent and press Save to Vault.');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecording(true);
      setRecordSec(0);
      timerRef.current = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    } catch {
      setError('Microphone permission denied. Enable microphone access to voluntarily record audio.');
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    setRecording(false);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('File size must be under 3 MB.');
      return;
    }
    const mediaType: 'audio' | 'photo' | 'document' = file.type.startsWith('image/')
      ? 'photo'
      : file.type.startsWith('audio/')
        ? 'audio'
        : 'document';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingUpload({
          mediaType,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          dataBase64: reader.result,
        });
        if (!title) setTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  }

  async function saveToVault(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingUpload) {
      setError('Please record an audio clip or select a photo/file first.');
      return;
    }
    setError('');
    setNotice('');

    let coords: { latitude: number | null; longitude: number | null } = { latitude: null, longitude: null };
    try {
      const pos = await getBrowserPosition(4000);
      coords = { latitude: pos.latitude, longitude: pos.longitude };
    } catch {
      // optional tag
    }

    try {
      await apiFetch('/api/vault', {
        method: 'POST',
        body: JSON.stringify({
          title,
          incidentCode,
          notes,
          consentConfirmed: consent,
          ...pendingUpload,
          ...coords,
        }),
      });
      setTitle('');
      setIncidentCode('');
      setNotes('');
      setConsent(false);
      setPendingUpload(null);
      setNotice('Evidence securely saved to your private vault.');
      await loadVault();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save evidence.');
    }
  }

  async function downloadItem(item: EvidenceVaultItem) {
    const token = getStoredToken();
    const res = await fetch(`/api/vault/${item.id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'same-origin',
    });
    if (!res.ok) {
      setError('Download failed.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function deleteItem(id: string) {
    try {
      await apiFetch(`/api/vault/${id}`, { method: 'DELETE' });
      setNotice('Evidence item permanently deleted.');
      await loadVault();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  }

  return (
    <AppShell title="Emergency Evidence Vault" breadcrumb="SafeHer / Private Owner-Only Storage">
      <div className="mb-5 p-4 rounded-xl bg-white border border-[#E5E2F0] flex items-start gap-3 text-xs text-[#4A4665] leading-relaxed">
        <Lock size={16} className="text-[#6C3CE9] shrink-0 mt-0.5" />
        <p>
          <strong>Strict Privacy &amp; Consent Guarantee:</strong> Files saved here are strictly private to your authenticated account—never public and never browsable by other users or administrators. SafeHer never secretly records or uploads audio in the background.
        </p>
      </div>

      {error && <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-5 p-3.5 rounded-xl bg-[#F1EEF9] border border-[#D8D3E8] text-sm text-[#17152B]">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={saveToVault} className="lg:col-span-6 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#17152B]">Voluntarily Save Evidence</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="px-4 py-3 rounded-lg bg-[#E53935] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Square size={15} /> Stop Recording ({recordSec}s)
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                className="px-4 py-3 rounded-lg border border-[#D8D3E8] hover:border-[#6C3CE9] text-sm font-semibold text-[#17152B] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Mic size={16} className="text-[#E53935]" /> Record Audio Clip
              </button>
            )}

            <label className="px-4 py-3 rounded-lg border border-[#D8D3E8] hover:border-[#6C3CE9] text-sm font-semibold text-[#17152B] inline-flex items-center justify-center gap-2 cursor-pointer">
              <Upload size={16} className="text-[#6C3CE9]" />
              Upload Photo / File
              <input
                type="file"
                accept="image/*,audio/*,application/pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {pendingUpload && (
            <div className="p-3 rounded-lg bg-[#F7F5FC] border border-[#D8D3E8] text-xs text-[#17152B]">
              Ready to save: <strong className="font-mono">{pendingUpload.fileName}</strong> ({pendingUpload.mediaType})
            </div>
          )}

          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Title *</span>
            <input
              type="text"
              required
              placeholder="e.g., Street incident audio note"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Linked Incident Code (Optional)</span>
            <input
              type="text"
              placeholder="e.g., SH-20261222-XXXX"
              value={incidentCode}
              onChange={(e) => setIncidentCode(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>

          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Notes (Optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>

          <label className="flex items-start gap-2.5 text-xs text-[#4A4665] cursor-pointer">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-[#6C3CE9]"
            />
            <span>I confirm I am voluntarily recording or uploading this evidence for personal safekeeping.</span>
          </label>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-sm font-semibold cursor-pointer"
          >
            Save to Private Vault
          </button>
        </form>

        <div className="lg:col-span-6 bg-white border border-[#E5E2F0] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#17152B] mb-4">My Saved Evidence ({items.length})</h2>
          {items.length === 0 ? (
            <p className="text-sm text-[#645E80] py-8 text-center">No saved evidence items yet.</p>
          ) : (
            <div className="divide-y divide-[#F0EDF8]">
              {items.map((item) => (
                <div key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="p-2 rounded-lg bg-[#F7F5FC] text-[#6C3CE9] shrink-0">
                      {item.mediaType === 'audio' ? (
                        <Mic size={16} />
                      ) : item.mediaType === 'photo' ? (
                        <Image size={16} />
                      ) : (
                        <FileText size={16} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#17152B] truncate">{item.title}</p>
                      <p className="text-xs text-[#645E80] mt-0.5">
                        {item.mediaType} · {Math.max(1, Math.round(item.sizeBytes / 1024))} KB ·{' '}
                        {formatDateTime(item.recordedAt)}
                      </p>
                      {item.incidentCode && (
                        <p className="text-[11px] font-mono text-[#6C3CE9] mt-0.5">{item.incidentCode}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void downloadItem(item)}
                      className="p-2 rounded-md border border-[#D8D3E8] hover:bg-[#F7F5FC] text-[#17152B] cursor-pointer"
                      aria-label="Download evidence"
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteItem(item.id)}
                      className="p-2 rounded-md border border-red-200 hover:bg-red-50 text-[#E53935] cursor-pointer"
                      aria-label="Delete evidence"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
