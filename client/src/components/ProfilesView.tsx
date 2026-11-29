import React, { useState } from 'react';
import {
  UserPlus,
  UserCheck,
  Trash2,
  Building2,
  Mail,
  Phone,
  MapPin,
  CheckCircle2
} from 'lucide-react';
import { api } from '../api';
import type { Site, UserProfile } from '../types';

interface ProfilesViewProps {
  profiles: UserProfile[];
  sites: Site[];
  onRefresh: () => void;
}

const AVATAR_COLORS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6'];

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  profiles,
  sites,
  onRefresh
}) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Farm & Plantation Manager');
  const [organization, setOrganization] = useState('SylvaGuard Farms');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredSiteId, setPreferredSiteId] = useState<string>(
    sites[0] ? String(sites[0].id) : ''
  );
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [notes, setNotes] = useState('');
  const [banner, setBanner] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.createUserProfile({
      name,
      role,
      organization,
      email,
      phone,
      preferred_site_id: preferredSiteId ? Number(preferredSiteId) : null,
      avatar_color: avatarColor,
      set_active: true,
      notes
    });
    setName('');
    setEmail('');
    setPhone('');
    setNotes('');
    setBanner(`Created & switched to profile "${created.name}".`);
    onRefresh();
  };

  const handleSwitch = async (id: number) => {
    const updated = await api.updateUserProfile(id, { is_active: true });
    setBanner(`Active profile switched to "${updated.name}".`);
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    if (profiles.length <= 1) return;
    await api.deleteUserProfile(id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Farm & Plantation Operator Profiles
            </h2>
            <p className="text-xs text-slate-400">
              Create and switch between farm manager, agronomist, or field ranger profiles with preferred sites and alert contacts.
            </p>
          </div>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {banner}
          </span>
          <button onClick={() => setBanner('')} className="text-emerald-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Profile Form */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-emerald-500/25 bg-slate-900/70 p-5 space-y-3.5"
        >
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-emerald-400" />
            Create New Profile
          </h3>

          <div>
            <label className="text-xs text-slate-400">Full Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Arjun Deshmukh"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400">Role</label>
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Farm / Organization</label>
              <input
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400">Alert Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@farm.org"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">SMS / Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91-..."
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Primary Plantation Site</label>
            <select
              value={preferredSiteId}
              onChange={(e) => setPreferredSiteId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              <option value="">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400">Profile Badge Color</label>
            <div className="mt-1.5 flex items-center gap-2">
              {AVATAR_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setAvatarColor(c)}
                  className={`h-6 w-6 rounded-full border-2 transition ${
                    avatarColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Notes</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Responsibilities or shift details"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <button className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-bold text-white transition">
            Create & Activate Profile
          </button>
        </form>

        {/* Saved Profiles List */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
          {profiles.map((p) => (
            <div
              key={p.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                p.is_active
                  ? 'border-emerald-500/60 bg-emerald-950/20'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-10 w-10 rounded-xl flex items-center justify-center text-sm font-bold text-white shrink-0"
                      style={{ backgroundColor: p.avatar_color || '#10b981' }}
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        {p.name}
                        {p.is_active ? (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Active
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-emerald-400">{p.role}</div>
                    </div>
                  </div>
                  {profiles.length > 1 && (
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="p-1 text-slate-500 hover:text-rose-400"
                      title="Delete profile"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-300">
                  <div className="flex items-center gap-2 text-slate-400">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{p.organization}</span>
                  </div>
                  {p.email && (
                    <div className="flex items-center gap-2 text-slate-400">
                      <Mail className="w-3.5 h-3.5" />
                      <span>{p.email}</span>
                    </div>
                  )}
                  {p.phone && (
                    <div className="flex items-center gap-2 text-slate-400">
                      <Phone className="w-3.5 h-3.5" />
                      <span>{p.phone}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-slate-400">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Site: {p.preferred_site_name || 'All Sites'}</span>
                  </div>
                </div>
                {p.notes && <p className="mt-2 text-[11px] text-slate-500">{p.notes}</p>}
              </div>

              {!p.is_active && (
                <button
                  onClick={() => handleSwitch(p.id)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 py-1.5 text-xs font-semibold text-slate-200 transition"
                >
                  Switch to This Profile
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
