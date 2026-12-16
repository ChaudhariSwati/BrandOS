import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Application render error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="error-boundary">
          <div className="card">
            <p className="eyebrow">Something went wrong</p>
            <h1>We couldn't load this page</h1>
            <p className="muted">Your work is safe. Return to the dashboard or reload this page.</p>
            <div className="flex gap-8">
              <Link className="btn btn-primary" to="/">Go to dashboard</Link>
              <button className="btn btn-secondary" onClick={() => window.location.reload()}>Reload</button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
