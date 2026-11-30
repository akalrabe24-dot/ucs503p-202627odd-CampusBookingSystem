import { useState, type FormEvent } from 'react';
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
  if (auth.isAuthenticated) return <Navigate to="/" replace />;
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setError(''); setMessage(''); setBusy(true);
    try {
      if (register) {
        const ready = await auth.signUp(email, password, name.trim());
        if (!ready) setMessage('Check your email to confirm your account, then sign in.');
      } else await auth.signIn(email, password);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign-in failed.'); }
    finally { setBusy(false); }
  };
  return <main className="signin-page"><section className="signin-story"><Link to="/" className="wordmark" aria-label="Campus Reserve home"><span>CAMPUS</span><span>RESERVE.</span></Link><div className="signin-title"><span className="eyebrow">THAPAR INSTITUTE · PATIALA</span><h1>Good things<br />start with<br /><em>a space.</em></h1></div>{!imageFailed && <img className="signin-image" src={campusPhoto} alt="Thapar Learning Laboratory courtyard" onError={() => setImageFailed(true)} />}<p className="signin-caption">The Learning Laboratory · McCullough Mulvin Architects</p></section><section className="signin-form-side"><div className="signin-form-wrap"><h2>{register ? 'Create your account.' : 'Welcome back.'}</h2><p>Use your account to request a room and track permissions.</p><form onSubmit={submit}>
    {register && <><label htmlFor="full-name">Full name</label><input id="full-name" value={name} onChange={e => setName(e.target.value)} required maxLength={120} autoComplete="name" /></>}
    <label htmlFor="email">Email</label><input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" />
    <label htmlFor="password">Password</label><input id="password" type="password" required minLength={register ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} autoComplete={register ? 'new-password' : 'current-password'} />
    {(error || auth.error) && <p role="alert">{error || auth.error}</p>}{message && <p role="status">{message}</p>}
    <button className="button-primary" type="submit" disabled={busy || !backend}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form><button className="underlined-link" onClick={() => { setRegister(!register); setError(''); setMessage(''); }}>{register ? 'Already registered? Sign in' : 'New here? Create an account'}</button><p className="signin-footnote">Staff permissions are assigned by the campus administrator.</p><a href={import.meta.env.BASE_URL + 'project.html#documentation'} className="underlined-link">Project documentation</a></div></section></main>;
};
