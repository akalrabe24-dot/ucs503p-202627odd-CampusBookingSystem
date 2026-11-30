import { ArrowDown, ArrowUpRight, CalendarDays, FileText, GitBranch, MapPin, ShieldCheck, Workflow } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { campusPhoto } from './CampusOverview';

const repository = 'https://github.com/akalrabe24-dot/ucs503p-202627odd-CampusBookingSystem';
const sections = [
  { id: 'about', label: 'About' },
  { id: 'features', label: 'Features' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'team', label: 'Team' },
];

const features = [
  { icon: MapPin, title: 'Find a space', description: 'Browse campus locations and check room capacity, facilities and hourly availability.' },
  { icon: CalendarDays, title: 'Request a booking', description: 'Choose a room and time for a society preparation, workshop, or event. The system checks for overlapping requests.' },
  { icon: ShieldCheck, title: 'Review and track', description: 'Assigned room coordinators approve or reject requests. Students can track decisions and updates in their account.' },
];

const documents = [
  { icon: FileText, title: 'Final project report', description: 'Project scope, system design and implementation.', href: repository + '/blob/master/docs/Campus_Booking_System_Final.pdf', action: 'Read report' },
  { icon: Workflow, title: 'System diagrams', description: 'Data flow, use cases, activity, sequence, class and ER diagrams.', href: repository + '/tree/master/docs/Diagrams_CampusBookingSystem', action: 'Browse diagrams' },
  { icon: GitBranch, title: 'Source and setup', description: 'Application code, database migrations and testing instructions.', href: repository + '/tree/master/code', action: 'View application code' },
];

const team = [
  { name: 'Aayati Kalra', initials: 'AK', roll: '1024030783' },
  { name: 'Rishita Jain', initials: 'RJ', roll: '1024030782' },
  { name: 'Aditya Bhardwaj', initials: 'AB', roll: '1024030777' },
];

export function ProjectDocumentation() {
  const { hash } = useLocation();
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    document.getElementById(hash.slice(1))?.focus({ preventScroll: true });
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return <div className="portal-shell">
    <header className="masthead project-masthead">
      <Link to="/documentation" className="wordmark" aria-label="Campus Reserve project home">
        <span>CAMPUS</span><span>RESERVE<span className="wordmark-period">.</span></span>
      </Link>
      <nav aria-label="Project sections">
        {sections.map(({ id, label }) => <Link key={id} to={'/documentation#' + id}>{label}</Link>)}
      </nav>
      <Link className="button-primary" to="/">Open booking portal <ArrowUpRight size={18} aria-hidden="true" /></Link>
    </header>

    <main className="portal-main project-docs">
      <header className={`project-docs-hero${imageFailed ? ' project-docs-hero-text' : ''}`}>
        <div className="project-docs-intro">
          <p className="eyebrow">THAPAR INSTITUTE · UCS503P</p>
          <h1>Campus <em>Reserve.</em></h1>
          <p>A room booking and approval system for student societies, workshops and campus events.</p>
          <div className="project-docs-actions">
            <a className="button-primary" href={repository}>View GitHub repository <ArrowUpRight size={18} aria-hidden="true" /></a>
            <Link className="underlined-link" to="/documentation#documentation">Explore documentation <ArrowDown size={16} aria-hidden="true" /></Link>
          </div>
        </div>
        {!imageFailed && <figure className="project-docs-photo">
          <img src={campusPhoto} alt="Courtyard and sandstone buildings at Thapar Institute’s Learning Laboratory" onError={() => setImageFailed(true)} />
          <figcaption>The Learning Laboratory, Patiala · <a href="https://mcculloughmulvin.com/projects/thapar-university-learning-centre">McCullough Mulvin Architects</a></figcaption>
        </figure>}
      </header>

      <section id="about" tabIndex={-1} className="project-docs-about">
        <h2>About the project</h2>
        <p>Campus Reserve brings room availability, booking requests and coordinator decisions into one portal. Students submit requests for the space they need. Coordinators review bookings for their assigned locations, and administrators maintain rooms, societies and account access.</p>
      </section>

      <section id="features" tabIndex={-1} className="project-docs-section">
        <h2>What you can do</h2>
        <ul className="project-docs-grid">
          {features.map(({ icon: Icon, title, description }) => <li key={title}>
            <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
          </li>)}
        </ul>
      </section>

      <section id="documentation" tabIndex={-1} className="project-docs-section">
        <h2>Project documentation</h2>
        <ul className="project-docs-grid">
          {documents.map(({ icon: Icon, title, description, href, action }) => <li key={title}>
            <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
            <a className="underlined-link" href={href}>{action}<ArrowUpRight size={16} aria-hidden="true" /></a>
          </li>)}
        </ul>
      </section>

      <section id="team" tabIndex={-1} className="project-docs-section">
        <h2>Project team</h2>
        <ul className="project-docs-grid">
          {team.map(({ name, initials, roll }) => <li key={roll}>
            <span className="project-team-initials" aria-hidden="true">{initials}</span>
            <h3>{name}</h3>
            <p>Roll no. {roll}</p>
          </li>)}
        </ul>
      </section>
    </main>
    <footer className="portal-footer">
      <span>Campus Reserve</span>
      <a className="underlined-link" href={repository}>GitHub repository</a>
    </footer>
  </div>;
}
