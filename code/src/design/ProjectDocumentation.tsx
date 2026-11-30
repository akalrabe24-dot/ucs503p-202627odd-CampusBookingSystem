import { ArrowUpRight, FileText, GitBranch, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';

const repository = 'https://github.com/akalrabe24-dot/ucs503p-202627odd-CampusBookingSystem';
const documents = [
  {
    icon: FileText,
    title: 'Final project report',
    description: 'Read the project scope, design, and implementation write-up.',
    href: repository + '/blob/master/docs/Campus_Booking_System_Final.pdf',
    action: 'Read report',
  },
  {
    icon: Workflow,
    title: 'System diagrams',
    description: 'Browse the data flow, use case, activity, sequence, class, and ER diagrams.',
    href: repository + '/tree/master/docs/Diagrams_CampusBookingSystem',
    action: 'Browse diagrams',
  },
  {
    icon: GitBranch,
    title: 'Source and setup',
    description: 'Find the app source, database migrations, and instructions for running the tests.',
    href: repository + '/tree/master/code',
    action: 'View application code',
  },
];

export function ProjectDocumentation() {
  return <div className="portal-shell">
    <header className="masthead">
      <Link to="/" className="wordmark" aria-label="Campus Reserve home">
        <span>CAMPUS</span><span>RESERVE<span className="wordmark-period">.</span></span>
      </Link>
      <Link className="button-primary" to="/">Open booking portal <ArrowUpRight size={18} aria-hidden="true" /></Link>
    </header>
    <main className="portal-main project-docs" aria-labelledby="project-docs-title">
      <header className="project-docs-intro">
        <p className="eyebrow">THAPAR INSTITUTE · UCS503P</p>
        <h1 id="project-docs-title">Project <em>documentation.</em></h1>
        <p>Campus Reserve lets students request rooms for society preparation, workshops, and events. Room coordinators review requests for their assigned locations.</p>
      </header>
      <section aria-labelledby="project-docs-resources">
        <h2 id="project-docs-resources" className="project-docs-section-title">Reports, diagrams and code</h2>
        <ul className="project-docs-grid">
          {documents.map(({ icon: Icon, title, description, href, action }) => <li key={title}>
            <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
            <a className="underlined-link" href={href}>{action}<ArrowUpRight size={16} aria-hidden="true" /></a>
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
