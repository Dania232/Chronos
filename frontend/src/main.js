import { createElement, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  const [message, setMessage] = useState('Loading API…');

  useEffect(() => {
    fetch('/api/hello')
      .then((response) => {
        if (!response.ok) throw new Error('API request failed');
        return response.json();
      })
      .then((data) => setMessage(data.message))
      .catch(() => setMessage('API unavailable'));
  }, []);

  return createElement('main', null,
    createElement('h1', null, 'Chronos'),
    createElement('p', null, message),
  );
}

createRoot(document.getElementById('root')).render(createElement(App));
