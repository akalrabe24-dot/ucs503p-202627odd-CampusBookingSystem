import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { storageService } from '../services/storageService';

export function CoordinatorAccessPage() {
  const { user } = useAuth();
  if (user.role === 'incharge') return <Navigate to="/incharge/pending" replace />;
  if (!user.requestedLocationIds?.length) return <Navigate to="/student/dashboard" replace />;

  const requested = new Set(user.requestedLocationIds);
  const blocks = storageService.getLocations().filter(location => requested.has(location.id));

  return <section className="mx-auto max-w-xl space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
    <div className="space-y-2">
      <p role="status" className="text-sm font-semibold text-amber-800">Awaiting administrator review</p>
      <h1 className="text-2xl font-extrabold text-slate-900">Room coordinator access requested</h1>
      <p className="text-slate-700">A campus administrator must approve your block assignment before booking requests appear in your queue. This page opens the queue automatically when your access is granted.</p>
    </div>
    <div>
      <h2 className="font-semibold text-slate-900">Requested blocks</h2>
      <ul className="mt-2 space-y-1 pl-5 list-disc text-slate-700">
        {blocks.map(block => <li key={block.id}>{block.name}</li>)}
      </ul>
    </div>
    <Link className="underlined-link" to="/student/dashboard">Continue to student overview</Link>
  </section>;
}
