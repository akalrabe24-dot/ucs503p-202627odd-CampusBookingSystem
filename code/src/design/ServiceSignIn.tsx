import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { campusPhoto } from './CampusOverview';
import { backend } from '../services/client';

export const ServiceSignIn = () => {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const [coordinator, setCoordinator] = useState(false);
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([]);
  const [locationError, setLocationError] = useState('');
  useEffect(() => {
    if (!register || !coordinator || !backend) return;
    let current = true;
    setLocationError('');
    backend.signupLocations().then(list => {
      if (current) setLocations(list);
    }).catch(() => {
      if (current) setLocationError('Could not load blocks. Switch account type and try again.');
    });
    return () => { current = false; };
  }, [register, coordinator]);
  if (auth.isAuthenticated) return <Navigate to="/" replace />;
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setError(''); setMessage(''); setBusy(true);
    try {
      if (register) {
        if (coordinator && locationIds.length === 0) {
          setError('Select at least one block.');
          return;
        }
        const ready = await auth.signUp(email, password, name.trim(), coordinator ? locationIds : []);
        if (!ready) setMessage(coordinator ? 'Confirm your email. An administrator must then approve your access to the selected blocks.' : 'Check your email to confirm your account, then sign in.');
      } else await auth.signIn(email, password);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign-in failed.'); }
    finally { setBusy(false); }
  };
  return <main className="signin-page"><section className="signin-story"><Link to="/" className="wordmark" aria-label="Campus Reserve home"><span>CAMPUS</span><span>RESERVE.</span></Link><div className="signin-title"><span className="eyebrow">THAPAR INSTITUTE · PATIALA</span><h1>Good things<br />start with<br /><em>a space.</em></h1></div>{!imageFailed && <img className="signin-image" src={campusPhoto} alt="Thapar Learning Laboratory courtyard" onError={() => setImageFailed(true)} />}<p className="signin-caption">The Learning Laboratory · McCullough Mulvin Architects</p></section><section className="signin-form-side"><div className="signin-form-wrap"><h2>{register ? 'Create your account.' : 'Welcome back.'}</h2><p>Use your account to request a room and track permissions.</p><form onSubmit={submit}>
    {register && <><label htmlFor="full-name">Full name</label><input id="full-name" value={name} onChange={e => setName(e.target.value)} required maxLength={120} autoComplete="name" /></>}
    {register && <>
      <label htmlFor="account-type">Account type</label>
      <select id="account-type" className="w-full border-b p-2" value={coordinator ? 'coordinator' : 'student'} onChange={e => setCoordinator(e.target.value === 'coordinator')}>
        <option value="student">Student</option><option value="coordinator">Room coordinator</option>
      </select>
      {coordinator && <fieldset className="signin-blocks">
        <legend>Which blocks do you coordinate?</legend>
        <p>Select one or more blocks. An administrator will review your request.</p>
        {locationError && <p role="alert">{locationError}</p>}
        {!locationError && locations.length === 0 && <p role="status">Loading blocks…</p>}
        {locations.map(location => <label key={location.id}>
          <input type="checkbox" checked={locationIds.includes(location.id)} onChange={event => {
            const checked = event.target.checked;
            setLocationIds(current => checked ? [...current, location.id] : current.filter(id => id !== location.id));
          }} /> {location.name}
        </label>)}
      </fieldset>}
    </>}
    <label htmlFor="email">Email</label><input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" />
    <label htmlFor="password">Password</label><input id="password" type="password" required minLength={register ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} autoComplete={register ? 'new-password' : 'current-password'} />
    {(error || auth.error) && <p role="alert">{error || auth.error}</p>}{message && <p role="status">{message}</p>}
    <button className="button-primary" type="submit" disabled={busy || !backend || (register && coordinator && locations.length === 0)}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form><button className="underlined-link" onClick={() => { setRegister(!register); setError(''); setMessage(''); }}>{register ? 'Already registered? Sign in' : 'New here? Create an account'}</button><p className="signin-footnote">Staff permissions are assigned by the campus administrator.</p></div></section></main>;
};
