import { useState } from 'react';
import { UserRole } from '@nonce/shared';
import './App.css';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="app">
      <h1 data-cy="app-heading">Nonce Web</h1>
      <p data-cy="shared-check">
        Shared contract loaded (default role: {UserRole.STUDENT}).
      </p>
      <div className="card">
        <button
          type="button"
          data-cy="counter-button"
          onClick={() => setCount(value => value + 1)}
        >
          Count is {count}
        </button>
      </div>
    </main>
  );
}
