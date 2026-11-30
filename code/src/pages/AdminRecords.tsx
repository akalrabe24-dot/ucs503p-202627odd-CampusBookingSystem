import { useEffect, useState, type FormEvent } from 'react';
import { storageService, subscribeToStorageChanges, type ManagedProfile } from '../services/storageService';
import { useMutation } from '../services/useMutation';
import type { CampusLocation, UserRole } from '../types';

const categories: CampusLocation['category'][] = ['Academic', 'Lecture Complex', 'Auditorium', 'Outdoor / Grounds', 'Common'];
const newLocation = (): CampusLocation => ({ id: '', name: '', description: '', category: 'Academic', totalRooms: 0 });
const field = 'block w-full rounded border border-slate-300 p-2 mb-3';
const panel = 'rounded-xl border border-slate-200 bg-white p-5 space-y-4';

export function LocationAdministration() {
  const [locations, setLocations] = useState(storageService.getLocations);
  const [record, setRecord] = useState(newLocation);
  const mutation = useMutation();
  useEffect(() => subscribeToStorageChanges(() => setLocations(storageService.getLocations())), []);
  function save(event: FormEvent) {
    event.preventDefault();
    void mutation.run(async () => {
      await storageService.saveLocation({ ...record, id: record.id || crypto.randomUUID(), name: record.name.trim() });
      setRecord(newLocation());
    });
  }
  return <section className={panel}>
    <h1 className="text-2xl font-bold">Locations</h1>
    <label>Choose a location<select className={field} value={record.id} onChange={event => setRecord(locations.find(location => location.id === event.target.value) ?? newLocation())}>
      <option value="">New location</option>
      {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
    </select></label>
    <form onSubmit={save}>
      <label>Name<input className={field} required maxLength={160} value={record.name} onChange={event => setRecord({ ...record, name: event.target.value })} /></label>
      <label>Category<select className={field} value={record.category} onChange={event => setRecord({ ...record, category: event.target.value as CampusLocation['category'] })}>
        {categories.map(category => <option key={category}>{category}</option>)}
      </select></label>
      <label>Description<textarea className={field} value={record.description} onChange={event => setRecord({ ...record, description: event.target.value })} /></label>
      <button type="submit" className="button-primary" disabled={mutation.busy}>{mutation.busy ? 'Saving…' : 'Save location'}</button>
    </form>
  </section>;
}

export function AccountAdministration() {
  const [profiles, setProfiles] = useState(storageService.getProfiles);
  const [profile, setProfile] = useState<ManagedProfile>();
  const mutation = useMutation();
  useEffect(() => subscribeToStorageChanges(() => setProfiles(storageService.getProfiles())), []);
  function save(event: FormEvent) {
    event.preventDefault();
    if (profile) void mutation.run(async () => { await storageService.saveProfile(profile); setProfile(undefined); });
  }
  return <section className={panel}>
    <h1 className="text-2xl font-bold">Accounts</h1>
    <label>Choose an account<select className={field} value={profile?.id ?? ''} onChange={event => setProfile(profiles.find(account => account.id === event.target.value))}>
      <option value="">Select a registered account</option>
      {profiles.map(account => <option key={account.id} value={account.id}>{account.name} ({account.email})</option>)}
    </select></label>
    {profile && <form onSubmit={save}>
      <label>Role<select className={field} value={profile.role} onChange={event => setProfile({ ...profile, role: event.target.value as UserRole })}>
        <option value="student">Student</option><option value="incharge">Permission in-charge</option><option value="admin">Administrator</option>
      </select></label>
      <label>Society<select className={field} value={profile.societyId ?? ''} onChange={event => setProfile({ ...profile, societyId: event.target.value || undefined })}>
        <option value="">No assigned society</option>
        {storageService.getSocieties().map(society => <option key={society.id} value={society.id}>{society.name}</option>)}
      </select></label>
      <label className="block mb-3"><input type="checkbox" checked={profile.active} onChange={event => setProfile({ ...profile, active: event.target.checked })} /> Active account</label>
      <button type="submit" className="button-primary" disabled={mutation.busy}>{mutation.busy ? 'Saving…' : 'Save account'}</button>
    </form>}
  </section>;
}
