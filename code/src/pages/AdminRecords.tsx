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
  const [saved, setSaved] = useState('');
  const mutation = useMutation();
  useEffect(() => subscribeToStorageChanges(() => setProfiles(storageService.getProfiles())), []);
  function save(event: FormEvent) {
    event.preventDefault();
    if (profile) void mutation.run(async () => { await storageService.saveProfile(profile); setSaved(profile.role === 'incharge' ? `Coordinator access saved for ${profile.name}.` : `Account saved for ${profile.name}.`); setProfile(undefined); });
  }
  return <section className={panel}>
    <h1 className="text-2xl font-bold">Accounts</h1>
    {saved && <p role="status" className="text-green-800">{saved}</p>}
    <label htmlFor="managed-account">Choose an account</label><select id="managed-account" className={field} value={profile?.id ?? ''} onChange={event => { setSaved(''); setProfile(profiles.find(account => account.id === event.target.value)); }}>
      <option value="">Select a registered account</option>
      {profiles.map(account => <option key={account.id} value={account.id}>{account.name} ({account.email}){account.requestedLocationIds?.length ? ' — block access requested' : ''}</option>)}
    </select>
    {profile && <form onSubmit={save}>
      <label htmlFor="managed-role">Role</label><select id="managed-role" className={field} value={profile.role} onChange={event => {
        const role = event.target.value as UserRole;
        const chosen = profile.coordinatorLocationIds?.length ? profile.coordinatorLocationIds : profile.requestedLocationIds;
        setProfile({ ...profile, role, coordinatorLocationIds: role === 'incharge' ? chosen : [] });
      }}>
        <option value="student">Student</option><option value="incharge">Room coordinator</option><option value="admin">Administrator</option>
      </select>
      {!!profile.requestedLocationIds?.length && <p className="mb-3">Requested blocks: {storageService.getLocations().filter(location => profile.requestedLocationIds?.includes(location.id)).map(location => location.name).join(', ')}</p>}
      {profile.role === 'incharge' && <fieldset className="mb-4">
        <legend>Blocks this coordinator can review</legend>
        {storageService.getLocations().map(location => <label key={location.id} className="block">
          <input type="checkbox" checked={profile.coordinatorLocationIds?.includes(location.id) ?? false} onChange={event => {
            const current = profile.coordinatorLocationIds ?? [];
            setProfile({ ...profile, coordinatorLocationIds: event.target.checked ? [...current, location.id] : current.filter(id => id !== location.id) });
          }} /> {location.name}
        </label>)}
      </fieldset>}
      <label>Society<select className={field} value={profile.societyId ?? ''} onChange={event => setProfile({ ...profile, societyId: event.target.value || undefined })}>
        <option value="">No assigned society</option>
        {storageService.getSocieties().map(society => <option key={society.id} value={society.id}>{society.name}</option>)}
      </select></label>
      <label className="block mb-3"><input type="checkbox" checked={profile.active} onChange={event => setProfile({ ...profile, active: event.target.checked })} /> Active account</label>
      <button type="submit" className="button-primary" disabled={mutation.busy || (profile.role === 'incharge' && !profile.coordinatorLocationIds?.length)}>{mutation.busy ? 'Saving…' : profile.role === 'incharge' && profile.requestedLocationIds?.length ? 'Approve block access' : 'Save account'}</button>
    </form>}
  </section>;
}
