import { useEffect, useState } from 'react';

const APP_ENV = (import.meta.env.VITE_APP_ENV || 'DEV').toUpperCase();

function App() {
  const [page, setPage] = useState('Dashboard');
  const [health, setHealth] = useState({ loading: true });

  useEffect(() => {
    fetch('/health')
      .then((response) => {
        if (!response.ok) throw new Error('Health check failed');
        return response.json();
      })
      .then((data) => setHealth({ loading: false, ...data }))
      .catch(() => setHealth({ loading: false, status: 'unavailable' }));
  }, []);

  const envClass = ['DEV', 'QA', 'PROD'].includes(APP_ENV) ? APP_ENV.toLowerCase() : 'unknown';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">P</span><span>pulse<span className="brand-dot">.</span></span></div>
        <div className="nav-label">WORKSPACE</div>
        {['Home', 'About', 'Dashboard'].map((item) => (
          <button key={item} className={`nav-item ${page === item ? 'active' : ''}`} onClick={() => setPage(item)}>
            <span className="nav-symbol">{item === 'Home' ? '⌂' : item === 'About' ? 'ⓘ' : '▦'}</span>{item}
          </button>
        ))}
        <div className="sidebar-bottom">
          <div className="avatar">DS</div>
          <div><strong>DevOps Team</strong><small>Project workspace</small></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {page}</div>
          <div className="topbar-right"><span className={`env-pill ${envClass}`}><i />{APP_ENV}</span><span className="user-dot">C</span></div>
        </header>

        {page === 'Dashboard' && (
          <>
            <section className="welcome">
              <div><div className="eyebrow">APPLICATION OVERVIEW</div><h1>Environment dashboard</h1><p>Monitor your application deployment and runtime health.</p></div>
              <div className="welcome-badge">✦ <span>Deployment ready</span></div>
            </section>
            <section className="stats-grid">
              <article className="stat-card"><div className="stat-top"><span>Environment</span><span className="stat-icon purple">⌘</span></div><strong>{APP_ENV}</strong><small>Current deployment target</small></article>
              <article className="stat-card"><div className="stat-top"><span>Application status</span><span className="stat-icon green">✓</span></div><strong className="status-text">{health.loading ? 'Checking…' : health.status === 'healthy' ? 'Healthy' : 'Unavailable'}</strong><small>Express health endpoint</small></article>
              <article className="stat-card"><div className="stat-top"><span>Service</span><span className="stat-icon blue">⌁</span></div><strong>Pulse Web</strong><small>React + Vite frontend</small></article>
            </section>
            <section className="content-grid">
              <article className="panel"><div className="panel-heading"><div><h2>Application health</h2><p>Live status from the backend service</p></div><span className={`health-label ${health.status === 'healthy' ? 'ok' : 'pending'}`}><i />{health.loading ? 'Checking' : health.status || 'Unknown'}</span></div>
                <div className="health-row"><span className="health-check">✓</span><div><strong>Backend API</strong><small>GET /health</small></div><b>{health.loading ? '…' : health.status === 'healthy' ? 'Operational' : 'Not reachable'}</b></div>
                <div className="health-row"><span className="health-check">✓</span><div><strong>Frontend</strong><small>Static assets served by Express</small></div><b>Operational</b></div>
                <div className="health-footer">Last checked: {health.timestamp ? new Date(health.timestamp).toLocaleString() : 'When page loaded'}</div>
              </article>
              <article className="panel environment-panel"><div className="panel-heading"><div><h2>Deployment environment</h2><p>Build-time environment configuration</p></div></div>
                <div className="environment-large"><span className={`env-orb ${envClass}`} /> <div><strong>{APP_ENV}</strong><small>Active environment</small></div></div>
                <p className="environment-note">Set <code>VITE_APP_ENV</code> before building to label this deployment as DEV, QA, or PROD.</p>
              </article>
            </section>
          </>
        )}

        {page === 'Home' && <section className="simple-page"><div className="eyebrow">WELCOME</div><h1>One view of your application.</h1><p>Pulse is a lightweight frontend created to demonstrate a branch-based DevOps CI/CD workflow.</p><button className="primary-button" onClick={() => setPage('Dashboard')}>Open dashboard →</button></section>}
        {page === 'About' && <section className="simple-page"><div className="eyebrow">ABOUT PULSE</div><h1>Built for deployment practice.</h1><p>This sample application uses React and Vite for the frontend, with a small Express server to serve production build files and expose a health endpoint.</p><div className="about-list"><span>Frontend <b>React + Vite</b></span><span>Application server <b>Node.js + Express</b></span><span>Health check <b>/health</b></span></div></section>}
        <footer>Pulse Dashboard <span>•</span> DevOps CI/CD Demo</footer>
      </main>
    </div>
  );
}

export default App;
