import React from 'react';

function LoadingScreen({ message = 'Loading workspace...' }) {
  return (
    <div className="loading-screen">
      <div className="spinner spinner-lg" />
      <p className="muted-text">{message}</p>
    </div>
  );
}

export default LoadingScreen;
