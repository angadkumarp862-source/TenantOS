import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

function NotFound() {
  return (
    <main className="center-page">
      <section className="error-card">
        <div className="error-icon-wrap">
          <Compass size={32} />
        </div>
        <span className="tenantos-kicker">404</span>
        <h1>Page Not Found</h1>
        <p className="muted-text">
          The requested page does not exist in this tenant workspace.
        </p>
        <div className="error-actions">
          <Link to="/dashboard" className="btn btn-primary">
            Back to Dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}

export default NotFound;
